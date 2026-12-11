from django.http import JsonResponse
from rest_framework import serializers, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from . import data_access
from .authentication import SupabaseAuthentication


class CourseSearchSerializer(serializers.Serializer):
    search = serializers.CharField(required=False, default="", allow_blank=True, max_length=200)
    limit = serializers.IntegerField(required=False, default=20, min_value=1, max_value=100)
    offset = serializers.IntegerField(required=False, default=0, min_value=0, max_value=2147483647)


class ReviewInputSerializer(serializers.Serializer):
    def validate(self, attrs):
        unexpected = set(self.initial_data) - set(self.fields)
        if unexpected:
            raise serializers.ValidationError(
                {field: "This field cannot be submitted." for field in sorted(unexpected)}
            )
        return attrs


class StudentReviewInputSerializer(ReviewInputSerializer):
    overall_rating = serializers.IntegerField(min_value=1, max_value=5)
    group_vs_solo = serializers.IntegerField(min_value=1, max_value=5)
    presentations = serializers.IntegerField(min_value=1, max_value=5)
    workload_in_class = serializers.IntegerField(min_value=1, max_value=5)
    workload_out_of_class = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(max_length=1000, required=False, allow_blank=True)
    anonymous = serializers.BooleanField(required=False, default=False)


class ProfessorCommentInputSerializer(ReviewInputSerializer):
    comment = serializers.CharField(max_length=1000)


def _review_input_serializer(request, *, partial=False):
    serializer_class = {
        "student": StudentReviewInputSerializer,
        "professor": ProfessorCommentInputSerializer,
    }.get(request.user.role)
    if serializer_class is None:
        raise PermissionDenied("A student or professor profile is required to post.")
    return serializer_class(data=request.data, partial=partial)


def _rating_summary(reviews):
    summary = {}
    for field in data_access.RATING_FIELDS:
        scores = [float(review[field]) for review in reviews if review.get(field) is not None]
        summary[field] = round(sum(scores) / len(scores), 1) if scores else None
    return summary


def _rating_counts(reviews):
    return {
        field: {
            str(score): sum(review.get(field) == score for review in reviews)
            for score in range(1, 6)
        }
        for field in data_access.RATING_FIELDS
    }


def _course_with_summary(course, reviews, detailed=False):
    reviews = [review for review in reviews if review.get("author_role") != "professor"]
    response = {
        **course,
        "review_count": len(reviews),
        "average_ratings": _rating_summary(reviews),
    }
    if detailed:
        response["rating_counts"] = _rating_counts(reviews)
    return response


def _public_review(review):
    response = {
        field: review.get(field)
        for field in data_access.REVIEW_FIELDS
        if field != "author_id"
    }
    is_anonymous = bool(review.get("anonymous"))
    author_type = "professor" if review.get("author_role") == "professor" else "student"
    response["author"] = (
        f"Anonymous {author_type}"
        if is_anonymous
        else review.get("author_name") or author_type.capitalize()
    )
    response["author_role"] = review.get("author_role")
    return response


def _is_owner(request, review):
    return review["author_id"] is not None and str(review["author_id"]) == str(request.user.pk)


def health(request):
    return JsonResponse({"status": "ok"})


@api_view(["GET"])
def courses(request):
    serializer = CourseSearchSerializer(data=request.query_params)
    serializer.is_valid(raise_exception=True)
    search = serializer.validated_data["search"]
    limit = serializer.validated_data["limit"]
    offset = serializer.validated_data["offset"]

    count, page = data_access.list_courses(search=search, limit=limit, offset=offset)
    reviews_by_course = {}
    for review in data_access.list_reviews_for_courses([course["id"] for course in page]):
        reviews_by_course.setdefault(review["course_id"], []).append(review)

    results = [
        _course_with_summary(course, reviews_by_course.get(course["id"], []))
        for course in page
    ]
    end = offset + len(results)
    return Response({
        "count": count,
        "next_offset": end if results and end < count else None,
        "results": results,
    })


@api_view(["GET"])
def course_detail(request, course_id):
    course = data_access.get_course(course_id)
    if course is None:
        return Response({"detail": "Course not found."}, status=status.HTTP_404_NOT_FOUND)

    reviews = data_access.list_reviews(course_id)
    return Response(_course_with_summary(course, reviews, detailed=True))


@api_view(["GET", "POST"])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticatedOrReadOnly])
def course_reviews(request, course_id):
    course = data_access.get_course(course_id)
    if course is None:
        return Response({"detail": "Course not found."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "GET":
        if request.query_params.get("mine") == "1":
            if not request.user.is_authenticated:
                raise PermissionDenied("Sign in to manage your reviews.")
            return Response(
                data_access.list_owned_review_ids(course_id, request.user.pk),
                headers={"Cache-Control": "private, no-store"},
            )
        reviews = data_access.list_reviews(course_id)
        return Response([_public_review(review) for review in reviews])

    serializer = _review_input_serializer(request)
    serializer.is_valid(raise_exception=True)
    review = data_access.create_review(
        course_id=course_id,
        author_id=request.user.pk,
        values=serializer.validated_data,
    )
    return Response(_public_review(review), status=status.HTTP_201_CREATED)


@api_view(["PATCH", "DELETE"])
@authentication_classes([SupabaseAuthentication])
@permission_classes([IsAuthenticatedOrReadOnly])
def review_detail(request, review_id):
    review = data_access.get_review(review_id)
    if review is None:
        return Response({"detail": "Review not found."}, status=status.HTTP_404_NOT_FOUND)
    if not _is_owner(request, review):
        return Response(
            {"detail": "You can only modify your own reviews."},
            status=status.HTTP_403_FORBIDDEN,
        )

    if request.method == "DELETE":
        if not data_access.delete_review(review_id, request.user.pk):
            return Response({"detail": "Review not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(status=status.HTTP_204_NO_CONTENT)

    serializer = _review_input_serializer(request, partial=True)
    serializer.is_valid(raise_exception=True)
    if not serializer.validated_data:
        return Response(
            {"detail": "At least one review field must be provided."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    updated = data_access.update_review(
        review_id=review_id,
        author_id=request.user.pk,
        values=serializer.validated_data,
    )
    if updated is None:
        return Response({"detail": "Review not found."}, status=status.HTTP_404_NOT_FOUND)
    return Response(_public_review(updated))
