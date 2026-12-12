from django.test import SimpleTestCase

from rag_chat.services.normalize_and_hybrid_rank_fuse import (
    ScoreSetElement,
    remove_results_more_than_stddev_below_mean,
)


def scored(*scores):
    return [ScoreSetElement(data=f"r{i}", score=s) for i, s in enumerate(scores)]


class RemoveResultsMoreThanStddevBelowMeanTests(SimpleTestCase):
    def test_empty(self):
        self.assertEqual(remove_results_more_than_stddev_below_mean([]), [])

    def test_single_result_is_kept(self):
        results = scored(0.42)
        self.assertEqual(remove_results_more_than_stddev_below_mean(results), results)

    def test_tied_scores_are_all_kept(self):
        for results in (scored(0.1, 0.1, 0.1), scored(0.7, 0.7), scored(0, 0)):
            with self.subTest(scores=[r.score for r in results]):
                self.assertEqual(
                    remove_results_more_than_stddev_below_mean(results), results
                )

    def test_drops_only_results_more_than_stddev_below_mean(self):
        # mean 0.5, stddev ~0.36: cutoff ~0.14, so only 0.05 goes.
        results = scored(0.9, 0.8, 0.25, 0.05)
        kept = remove_results_more_than_stddev_below_mean(results)
        self.assertEqual([r.data for r in kept], ["r0", "r1", "r2"])
