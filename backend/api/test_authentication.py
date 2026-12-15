import io
import json
from unittest.mock import patch
from urllib.error import HTTPError
from uuid import uuid4

from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIClient

from .models import Profile


@override_settings(
    SUPABASE_URL='https://example.invalid',
    SUPABASE_PUBLISHABLE_KEY='test-key',
)
class SupabaseAuthenticationTests(SimpleTestCase):
    url = '/api/v1/courses/1/reviews/?mine=1'

    def setUp(self):
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION='Bearer test-token')
        self.user_id = uuid4()

    @patch('api.authentication.urlopen')
    def test_malformed_authorization_headers_are_rejected(self, urlopen):
        for header in ('Basic test-token', 'Bearer', 'Bearer one two'):
            with self.subTest(header=header):
                self.client.credentials(HTTP_AUTHORIZATION=header)
                response = self.client.get(self.url)
                self.assertEqual(response.status_code, 401)
        urlopen.assert_not_called()

    @patch('api.authentication.Profile.objects.filter')
    @patch('api.authentication.urlopen')
    def test_rejected_or_expired_tokens_return_401(self, urlopen, profiles):
        # Supabase signals invalid/expired tokens using these HTTP statuses.
        for code in (400, 401, 403):
            with self.subTest(upstream_status=code):
                urlopen.side_effect = HTTPError(
                    'https://example.invalid/auth/v1/user', code,
                    'Token rejected', {}, io.BytesIO(b'{}'),
                )
                response = self.client.get(self.url)
                self.assertEqual(response.status_code, 401)
                self.assertIn('Invalid or expired access token', response.json()['detail'])
        profiles.assert_not_called()

    @patch('api.authentication.urlopen')
    @patch('api.authentication.Profile.objects.filter')
    def test_valid_token_without_profile_returns_403(self, profiles, urlopen):
        urlopen.return_value.__enter__.return_value = io.BytesIO(
            json.dumps({'id': str(self.user_id)}).encode()
        )
        profiles.return_value.first.return_value = None
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 403)
        profiles.assert_called_once_with(pk=self.user_id)

    @patch('api.views.data_access.list_owned_review_ids', return_value=[7])
    @patch('api.views.data_access.get_course', return_value={'id': 1})
    @patch('api.authentication.Profile.objects.filter')
    @patch('api.authentication.urlopen')
    def test_valid_token_resolves_profile_and_owned_reviews(
        self, urlopen, profiles, get_course, owned_reviews,
    ):
        for role in ('student', 'professor'):
            with self.subTest(role=role):
                # The account role is read from the database profile, not the token response.
                urlopen.return_value.__enter__.return_value = io.BytesIO(
                    json.dumps({'id': str(self.user_id), 'role': 'untrusted'}).encode()
                )
                profiles.return_value.first.return_value = Profile(id=self.user_id, role=role)
                response = self.client.get(self.url)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), [7])
                self.assertEqual(response['Cache-Control'], 'private, no-store')
                profiles.assert_called_with(pk=self.user_id)
                owned_reviews.assert_called_with(1, self.user_id)
                request = urlopen.call_args.args[0]
                self.assertEqual(request.full_url, 'https://example.invalid/auth/v1/user')
                self.assertEqual(request.get_header('Authorization'), 'Bearer test-token')
                self.assertEqual(request.get_header('Apikey'), 'test-key')
                self.assertEqual(urlopen.call_args.kwargs['timeout'], 5)

    @patch('api.authentication.Profile.objects.filter')
    @patch('api.authentication.urlopen')
    def test_malformed_auth_response_returns_503(self, urlopen, profiles):
        for payload in (b'not-json', b'{}', b'{"id":"not-a-uuid"}'):
            with self.subTest(payload=payload):
                urlopen.return_value.__enter__.return_value = io.BytesIO(payload)
                response = self.client.get(self.url)
                self.assertEqual(response.status_code, 503)
        profiles.assert_not_called()

    @patch('api.authentication.urlopen')
    def test_upstream_server_error_returns_503(self, urlopen):
        urlopen.side_effect = HTTPError(
            'https://example.invalid/auth/v1/user', 500,
            'Upstream server error', {}, io.BytesIO(b'{}'),
        )
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 503)

    @patch('api.authentication.urlopen')
    def test_missing_auth_configuration_returns_503(self, urlopen):
        for settings in ({'SUPABASE_URL': ''}, {'SUPABASE_PUBLISHABLE_KEY': ''}):
            with self.subTest(settings=settings), override_settings(**settings):
                response = self.client.get(self.url)
                self.assertEqual(response.status_code, 503)
        urlopen.assert_not_called()
