from django.apps import apps
from django.db import transaction
from django.db.models import F, Q
from rest_framework.exceptions import APIException


class StorageUnavailable(APIException):
    status_code = 503
    default_detail = "Course and review database models have not been connected yet."
    default_code = "storage_unavailable"


COURSE_FIELDS = ("id", "title", "professor")
RATING_FIELDS = (
    "overall_rating",
    "group_vs_solo",
    "presentations",
    "workload_in_class",
    "workload_out_of_class",
)
REVIEW_FIELDS = (
    "id",
    "course_id",
    "author_id",
    "semester",
    *RATING_FIELDS,
    "comment",
    "anonymous",
    "created_at",
)


def _model(name):
    try:
        return apps.get_model("api", name)
    except LookupError as exc:
        raise StorageUnavailable() from exc


def _course_data(course):
    return {
        **{field: getattr(course, field) for field in COURSE_FIELDS},
        "code": getattr(course, "code", None),
        "credits": getattr(course, "credits", None),
    }


def _review_data(review):
    return {
        **{field: getattr(review, field) for field in REVIEW_FIELDS if field != "semester"},
        "semester": review.course.semester,
        "author_name": review.author.full_name if review.author else None,
        "author_role": review.author.role if review.author else None,
    }


def list_courses(search="", limit=20, offset=0):
    Course = _model("Course")
    courses = Course.objects.all().order_by("id")
    if search:
        courses = courses.filter(Q(title__icontains=search) | Q(code__icontains=search))

    count = courses.count()
    page = courses[offset:offset + limit]
    return count, [_course_data(course) for course in page]


def list_reviews_for_courses(course_ids):
    if not course_ids:
        return []
    Review = _model("Review")
    reviews = Review.objects.filter(course_id__in=course_ids)
    return [_review_data(review) for review in reviews]


def get_course(course_id):
    Course = _model("Course")
    course = Course.objects.filter(pk=course_id).first()
    return _course_data(course) if course is not None else None


def list_all_reviews():
    Review = _model("Review")
    return Review.objects.values("course_id", *RATING_FIELDS, author_role=F("author__role"))


def list_reviews(course_id):
    Review = _model("Review")
    return [
        _review_data(review)
        for review in Review.objects.filter(course_id=course_id)
        .select_related("course", "author")
        .order_by("-created_at", "-pk")
    ]


def get_review(review_id):
    Review = _model("Review")
    review = Review.objects.select_related("author").filter(pk=review_id).first()
    return _review_data(review) if review is not None else None


def list_owned_review_ids(course_id, author_id):
    Review = _model("Review")
    return list(
        Review.objects.filter(course_id=course_id, author_id=author_id)
        .values_list("pk", flat=True)
    )


def create_review(course_id, author_id, values):
    Review = _model("Review")
    review = Review.objects.create(course_id=course_id, author_id=author_id, **values)
    return _review_data(review)


def update_review(review_id, author_id, values):
    Review = _model("Review")
    with transaction.atomic():
        updated = Review.objects.filter(pk=review_id, author_id=author_id).update(**values)
        if not updated:
            return None
        review = Review.objects.get(pk=review_id)
        return _review_data(review)


def delete_review(review_id, author_id):
    Review = _model("Review")
    deleted, _ = Review.objects.filter(pk=review_id, author_id=author_id).delete()
    return deleted > 0
