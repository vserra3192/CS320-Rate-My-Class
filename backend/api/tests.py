from unittest.mock import patch
from uuid import uuid4
from django.test import SimpleTestCase, TransactionTestCase
from django.db import connection
from rest_framework.test import APIClient
from .models import Course, Profile, Review
from .data_access import list_courses
from .views import _rating_summary, StudentReviewInputSerializer, ProfessorCommentInputSerializer

# Create your tests here.

class HealthCheckTests(SimpleTestCase):

    def test_health_endpoint(self):
        response = self.client.get("/api/health/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {"status": "ok"}
        )


class CoursePaginationTests(SimpleTestCase):
    @patch("api.data_access.list_reviews_for_courses", return_value=[])
    @patch("api.data_access.list_courses")
    def test_first_page(self, list_courses, list_reviews):
        page = [{"id": i, "title": f"Course {i}", "professor": "Instructor"} for i in range(1, 21)]
        list_courses.return_value = (25, page)
        response = self.client.get("/api/v1/courses/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["count"], 25)
        self.assertEqual(len(response.json()["results"]), 20)
        self.assertEqual(response.json()["next_offset"], 20)
        list_courses.assert_called_once_with(search="", limit=20, offset=0)
        list_reviews.assert_called_once_with(list(range(1, 21)))

    @patch("api.data_access.list_reviews_for_courses", return_value=[])
    @patch("api.data_access.list_courses")
    def test_last_page(self, list_courses, list_reviews):
        list_courses.return_value = (11, [{"id": 11, "title": "Geography", "professor": "Instructor"}])
        response = self.client.get("/api/v1/courses/", {"search": "g", "limit": 10, "offset": 10})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["results"][0]["id"], 11)
        self.assertIsNone(response.json()["next_offset"])
        list_courses.assert_called_once_with(search="g", limit=10, offset=10)

    @patch("api.data_access.list_reviews_for_courses", return_value=[])
    @patch("api.data_access.list_courses", return_value=(0, []))
    def test_no_matches(self, list_courses, list_reviews):
        response = self.client.get("/api/v1/courses/", {"search": "zzzzzz"})
        self.assertEqual(response.json(), {"count": 0, "next_offset": None, "results": []})

    @patch("api.data_access.list_reviews_for_courses", return_value=[])
    @patch("api.data_access.list_courses")
    def test_second_page(self, list_courses, list_reviews):
        page = [{"id": i, "title": f"Geography {i}", "professor": "Instructor"} for i in range(21, 41)]
        list_courses.return_value = (45, page)
        response = self.client.get("/api/v1/courses/", {"search": "g", "limit": 20, "offset": 20})
        self.assertEqual(response.status_code, 200)
        self.assertEqual([course["id"] for course in response.json()["results"]], list(range(21, 41)))
        self.assertEqual(response.json()["next_offset"], 40)
        list_courses.assert_called_once_with(search="g", limit=20, offset=20)
        list_reviews.assert_called_once_with(list(range(21, 41)))

    def test_invalid_pagination(self):
        for params in ({"limit": 0}, {"limit": 101}, {"offset": -1}, {"offset": "abc"}):
            with self.subTest(params=params):
                self.assertEqual(self.client.get("/api/v1/courses/", params).status_code, 400)

class ReviewTests(SimpleTestCase):
    def test_review_avg(self):
        reviews = [
            {"overall_rating": 4},
            {"overall_rating": 5},
        ]
        self.assertEqual(_rating_summary(reviews)["overall_rating"], 4.5) #review average is calculated correctly

        reviews.append({"overall_rating": 3})
        self.assertEqual(_rating_summary(reviews)["overall_rating"], 4.0) #review avg is updated when review included

        reviews.remove({"overall_rating": 5})
        self.assertEqual(_rating_summary(reviews)["overall_rating"], 3.5) #review avg is updated when review deleted

    def test_comments_optional(self): 
        data = {
            "overall_rating": 4,
            "group_vs_solo": 3,
            "presentations": 5,
            "workload_in_class": 2,
            "workload_out_of_class": 4,
        }

        student = StudentReviewInputSerializer(data = data)
        prof = ProfessorCommentInputSerializer(data = {})

        self.assertTrue(student.is_valid(), student.errors) # student can submit review without comment
        self.assertNotIn("comment", student.validated_data) 

        self.assertFalse(prof.is_valid()) #validation should fail since there's no comment in data
        self.assertIn("comment", prof.errors) # prof cannot submit review without comment

    def test_comments_maxlength(self): # review comment is limited to 1000 characters
        data = {
            "overall_rating": 4,
            "group_vs_solo": 3,
            "presentations": 5,
            "workload_in_class": 2,
            "workload_out_of_class": 4,
            "comment": "w"*1000
        }

        student = StudentReviewInputSerializer(data = data)
        prof = ProfessorCommentInputSerializer(data = {"comment": data["comment"]})

        self.assertTrue(student.is_valid(), student.errors)
        self.assertTrue(prof.is_valid(), prof.errors)

        data["comment"] = "w"*1001
        student = StudentReviewInputSerializer(data = data)
        prof = ProfessorCommentInputSerializer(data = {"comment": data["comment"]})
        
        self.assertFalse(student.is_valid())
        self.assertIn("comment", student.errors)

        self.assertFalse(prof.is_valid())
        self.assertIn("comment", prof.errors)


class ReviewPermissionTests(TransactionTestCase):
    def setUp(self):
        with connection.schema_editor() as editor:
            editor.create_model(Course)
            editor.create_model(Profile)
            editor.create_model(Review)

        self.client = APIClient()
        self.student = Profile.objects.create(id=uuid4(), role="student")
        self.course = Course.objects.create(title="Software Engineering", code="CS320")
        self.url = f"/api/v1/courses/{self.course.id}/reviews/"
        self.data = {
            "overall_rating": 4,
            "group_vs_solo": 3,
            "presentations": 5,
            "workload_in_class": 2,
            "workload_out_of_class": 4,
            "comment": "The labs were helpful."
        }

    def tearDown(self):
        with connection.schema_editor() as editor:
            editor.delete_model(Review)
            editor.delete_model(Profile)
            editor.delete_model(Course)

    def test_student_can_post_review(self):
        self.client.force_authenticate(user=self.student)
        response = self.client.post(self.url, self.data, format="json")

        self.assertEqual(response.status_code, 201)
        review = Review.objects.get(course=self.course)
        self.assertEqual(review.author, self.student)
        self.assertEqual(review.overall_rating, 4)
        self.assertEqual(review.comment, self.data["comment"])

    def test_overall_rating_required(self):
        self.client.force_authenticate(user=self.student)
        del self.data["overall_rating"]
        response = self.client.post(self.url, self.data, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("overall_rating", response.json())
        self.assertFalse(Review.objects.exists())

    def test_student_cannot_edit_or_delete_another_review(self):
        author = Profile.objects.create(id=uuid4(), role="student")
        review = Review.objects.create(course=self.course, author=author, **self.data)
        url = f"/api/v1/reviews/{review.id}/"
        self.client.force_authenticate(user=self.student)

        edit = self.client.patch(url, {"comment": "Changed"}, format="json")
        delete = self.client.delete(url)

        self.assertEqual(edit.status_code, 403)
        self.assertEqual(delete.status_code, 403)
        review.refresh_from_db()
        self.assertEqual(review.comment, self.data["comment"])

    def test_guest_cannot_edit_or_delete_review(self):
        review = Review.objects.create(course=self.course, author=self.student, **self.data)
        url = f"/api/v1/reviews/{review.id}/"

        edit = self.client.patch(url, {"comment": "Changed"}, format="json")
        delete = self.client.delete(url)

        self.assertEqual(edit.status_code, 401)
        self.assertEqual(delete.status_code, 401)
        review.refresh_from_db()
        self.assertEqual(review.comment, self.data["comment"])

    def test_guest_cannot_post_review(self):
        response = self.client.post(self.url, self.data, format="json")

        self.assertEqual(response.status_code, 401)
        self.assertFalse(Review.objects.exists())


class SearchTests(TransactionTestCase):
    def test_relevant_search_results(self):
        with connection.schema_editor() as editor:
            editor.create_model(Course)
        try:
            Course.objects.create(
                title="Radioactive Biology",
                professor="Peter Parker",
                code="BIO616"
            )

            Course.objects.create(
                title="Advances in Cyberbio",
                professor="Dr. Heimerdinger",
                code="CYB413"
            )

            count, results = list_courses(search="bio")
            self.assertEqual(count, 2) #query returns relevant search results

            count, results = list_courses(search="RaDiO")
            self.assertEqual(count, 1)
            self.assertEqual(results[0]["title"], "Radioactive Biology") #search results are not case-sensitive

            count, results = list_courses(search="616")
            self.assertEqual(count, 1)
            self.assertEqual(results[0]["title"], "Radioactive Biology") #search results work for course numbers

        finally:
            with connection.schema_editor() as editor:
                editor.delete_model(Course)