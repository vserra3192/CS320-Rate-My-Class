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
