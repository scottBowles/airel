"""
Error logging for the GraphQL schema, through the /graphql/ endpoint the frontend uses.
"""

import json

from django.test import TestCase


class SchemaErrorLoggingTests(TestCase):
    def graphql(self, query):
        return self.client.post(
            "/graphql/", json.dumps({"query": query}), content_type="application/json"
        ).json()

    def test_signed_out_me_is_answered_without_logging(self):
        with self.assertNoLogs("strawberry.execution", level="ERROR"):
            result = self.graphql("query { me { id } }")
        self.assertEqual(result["errors"][0]["message"], "Unauthenticated.")

    def test_other_errors_are_still_logged(self):
        with self.assertLogs("strawberry.execution", level="ERROR"):
            self.graphql("query { noSuchField }")
