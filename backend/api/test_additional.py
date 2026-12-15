import random
import string
from unittest.mock import patch
from urllib.error import URLError
from uuid import uuid4

from django.db import connection
from django.test import SimpleTestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from .data_access import RATING_FIELDS
from .models import Course, Profile, Review
from .views import StudentReviewInputSerializer


class RatingValidationTests(SimpleTestCase):
    def test_rating_boundaries_accepted(self):
        for score in (1, 5):
            with self.subTest(score=score):
                data = dict.fromkeys(RATING_FIELDS, score)
                serializer = StudentReviewInputSerializer(data=data)
                self.assertTrue(serializer.is_valid(), serializer.errors)
                for field in RATING_FIELDS:
                    self.assertEqual(serializer.validated_data[field], score)

    def test_invalid_ratings_rejected(self):
        for field in RATING_FIELDS:
            for invalid in (0, 6, -1, 1.5, 'invalid'):
                with self.subTest(field=field, value=invalid):
                    data = dict.fromkeys(RATING_FIELDS, 3)
                    data[field] = invalid
                    serializer = StudentReviewInputSerializer(data=data)
                    self.assertFalse(serializer.is_valid())
                    self.assertIn(field, serializer.errors)

    def test_randomized_review_inputs(self):
        rng = random.Random(320)
        alphabet = string.ascii_letters + string.digits
        for i in range(40):
            with self.subTest(case=i):
                comment = ''.join(rng.choices(alphabet, k=rng.randint(1, 1000)))
                data = {field: rng.randint(1, 5) for field in RATING_FIELDS}
                data.update(comment=comment, anonymous=rng.choice([True, False]))
                serializer = StudentReviewInputSerializer(data=data)
                self.assertTrue(serializer.is_valid(), serializer.errors)
                self.assertEqual(dict(serializer.validated_data), data)


class AdditionalReviewWorkflowTests(TransactionTestCase):
    # The Supabase models are unmanaged. Create their tables only in the test DB.
    def setUp(self):
        with connection.schema_editor() as editor:
            editor.create_model(Course)
            editor.create_model(Profile)
            editor.create_model(Review)
        self.client = APIClient()
        self.course = Course.objects.create(title='Software Engineering', code='COMPSCI320')
        self.student = Profile.objects.create(
            id=uuid4(), full_name='Test Student', role='student'
        )
        self.professor = Profile.objects.create(
            id=uuid4(), full_name='Test Professor', role='professor'
        )
        self.course_url = f'/api/v1/courses/{self.course.pk}/'
        self.reviews_url = self.course_url + 'reviews/'
        self.ratings = dict.fromkeys(RATING_FIELDS, 4)

    def tearDown(self):
        with connection.schema_editor() as editor:
            editor.delete_model(Review)
            editor.delete_model(Profile)
            editor.delete_model(Course)

    def test_guest_can_read_student_and_professor_reviews(self):
        Review.objects.create(course=self.course, author=self.student,
                              comment='Student feedback', **self.ratings)
        Review.objects.create(course=self.course, author=self.professor,
                              comment='Professor feedback')
        response = self.client.get(self.reviews_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual({r['author_role'] for r in response.json()}, {'student', 'professor'})
        self.assertEqual({r['comment'] for r in response.json()},
                         {'Student feedback', 'Professor feedback'})

    def test_anonymous_review_hides_author(self):
        Review.objects.create(course=self.course, author=self.student,
                              anonymous=True, comment='Anonymous feedback', **self.ratings)
        response = self.client.get(self.reviews_url)
        self.assertEqual(response.status_code, 200)
        result = response.json()[0]
        self.assertEqual(result['author'], 'Anonymous student')
        self.assertNotIn('author_id', result)
        self.assertNotIn('author_name', result)
        self.assertNotIn(self.student.full_name, str(result))
        self.assertNotIn(str(self.student.pk), str(result))

    def test_public_review_displays_author_name(self):
        Review.objects.create(course=self.course, author=self.student,
                              anonymous=False, comment='Public feedback', **self.ratings)
        response = self.client.get(self.reviews_url)
        self.assertEqual(response.status_code, 200)
        result = response.json()[0]
        self.assertEqual(result['author'], self.student.full_name)
        self.assertNotIn('author_id', result)

    def test_professor_can_post_comment(self):
        self.client.force_authenticate(user=self.professor)
        response = self.client.post(self.reviews_url, {'comment': 'Course information'}, format='json')
        self.assertEqual(response.status_code, 201)
        review = Review.objects.get(course=self.course)
        self.assertEqual(review.author_id, self.professor.pk)
        self.assertEqual(review.comment, 'Course information')
        self.assertFalse(review.anonymous)
        for field in RATING_FIELDS:
            self.assertIsNone(getattr(review, field))

    def test_professor_cannot_post_ratings(self):
        self.client.force_authenticate(user=self.professor)
        for field in RATING_FIELDS:
            with self.subTest(field=field):
                response = self.client.post(self.reviews_url,
                    {'comment': 'Course information', field: 5}, format='json')
                self.assertEqual(response.status_code, 400)
                self.assertIn(field, response.json())
                self.assertFalse(Review.objects.exists())

    def test_professor_cannot_post_anonymously(self):
        self.client.force_authenticate(user=self.professor)
        response = self.client.post(self.reviews_url,
            {'comment': 'Course information', 'anonymous': True}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertIn('anonymous', response.json())
        self.assertFalse(Review.objects.exists())

    def test_professor_comments_excluded_from_rating_summary(self):
        Review.objects.create(course=self.course, author=self.student, **self.ratings)
        Review.objects.create(course=self.course, author=self.professor, comment='Course context')
        response = self.client.get(self.course_url)
        self.assertEqual(response.status_code, 200)
        result = response.json()
        self.assertEqual(result['review_count'], 1)
        for field in RATING_FIELDS:
            self.assertEqual(result['average_ratings'][field], 4.0)
            self.assertEqual(result['rating_counts'][field]['4'], 1)
            self.assertEqual(sum(result['rating_counts'][field].values()), 1)

    def test_owner_can_edit_review_and_update_average(self):
        review = Review.objects.create(course=self.course, author=self.student, **self.ratings)
        self.client.force_authenticate(user=self.student)
        url = f'/api/v1/reviews/{review.pk}/'
        response = self.client.patch(url, {'overall_rating': 2, 'comment': 'Updated feedback'}, format='json')
        self.assertEqual(response.status_code, 200)
        review.refresh_from_db()
        self.assertEqual(review.overall_rating, 2)
        self.assertEqual(review.comment, 'Updated feedback')
        response = self.client.get(self.course_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['average_ratings']['overall_rating'], 2.0)

    def test_owner_can_delete_review_and_update_summary(self):
        review = Review.objects.create(course=self.course, author=self.student, **self.ratings)
        self.client.force_authenticate(user=self.student)
        response = self.client.delete(f'/api/v1/reviews/{review.pk}/')
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Review.objects.filter(pk=review.pk).exists())
        response = self.client.get(self.course_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['review_count'], 0)
        self.assertIsNone(response.json()['average_ratings']['overall_rating'])

    def test_nonexistent_course_returns_404(self):
        missing_id = self.course.pk + 10000
        for suffix in ('/', '/reviews/'):
            with self.subTest(suffix=suffix):
                response = self.client.get(f'/api/v1/courses/{missing_id}{suffix}')
                self.assertEqual(response.status_code, 404)


class AuthenticationFailureTests(SimpleTestCase):
    @override_settings(SUPABASE_URL='https://example.invalid', SUPABASE_PUBLISHABLE_KEY='test-key')
    @patch('api.authentication.urlopen', side_effect=URLError('Simulated network failure'))
    def test_authentication_network_failure_returns_503(self, mock_urlopen):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION='Bearer test-token')
        response = client.post('/api/v1/courses/1/reviews/', {'comment': 'Test'}, format='json')
        self.assertEqual(response.status_code, 503)
        mock_urlopen.assert_called_once()
