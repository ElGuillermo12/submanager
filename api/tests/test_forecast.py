import unittest
from datetime import date, datetime
from types import SimpleNamespace

from forecast import madrid_today, next_due, summary, upcoming

REF = date(2027, 1, 20)


def fee(cents, day, month=None, first=REF, cancelled=None):
    return SimpleNamespace(cents=cents, day=day, month=month, first=first,
                           cadence="yearly" if month else "monthly", cancelled=cancelled)


class ForecastTest(unittest.TestCase):
    def test_january(self):
        subs = [fee(1000, 25), fee(6000, 29, 1)]
        data = summary(subs, REF)
        self.assertEqual((data["annual"], data["remaining"]), (18000, 7000))
        self.assertEqual(data["months"][1]["monthly"], 1000)
        self.assertEqual(data["months"][1]["yearly"], 0)
        self.assertEqual(data["until"], date(2028, 1, 1))
        self.assertEqual(len(data["months"]), 12)

    def test_exclusive_cancellation(self):
        limit = date(2027, 2, 25)
        sub = fee(1000, 25, cancelled=limit)
        self.assertEqual(summary([sub], REF)["months"][1]["monthly"], 0)
        before = date(2027, 2, 24)
        self.assertEqual(summary([sub], before)["count"], 1)
        self.assertIsNone(upcoming(sub, before))
        self.assertEqual(summary([sub], limit)["count"], 0)

    def test_month_end(self):
        for year, day in [(2027, 28), (2028, 29)]:
            self.assertEqual(next_due(31, None, date(year, 2, 1)), date(year, 2, day))
            self.assertEqual(next_due(31, None, date(year, 3, 1)), date(year, 3, 31))

    def test_leap_year(self):
        self.assertEqual(next_due(29, 2, date(2029, 1, 1)), date(2029, 2, 28))
        self.assertEqual(next_due(29, 2, date(2031, 3, 1)), date(2032, 2, 29))

    def test_local_midnight_and_cents(self):
        self.assertEqual(madrid_today(datetime.fromisoformat("2027-01-19T23:01:00Z")), REF)
        self.assertEqual(summary([fee(1, 20), fee(2, 20), fee(4, 19)], REF)["remaining"], 3)

    def test_remaining_includes_today_and_month_end_in_madrid(self):
        ref = madrid_today(datetime.fromisoformat("2027-01-19T23:01:00Z"))
        start = date(2027, 1, 1)
        fees = [
            fee(100, 19, first=start),             # Ahir
            fee(200, 20, first=start),             # Avui
            fee(400, 31, 1, first=start),          # Últim dia del mes
            fee(800, 1, 2, first=date(2027, 2, 1)),
        ]
        data = summary(fees, ref)
        self.assertEqual(data["remaining"], 600)
        self.assertEqual(data["months"][0]["monthly"], 200)
        self.assertEqual(data["months"][0]["yearly"], 400)
        self.assertEqual(summary(fees, date(2027, 1, 31))["remaining"], 400)

    def test_future_start_and_exclusive_end(self):
        sub = fee(123, 1, first=date(2028, 1, 1))
        self.assertEqual(upcoming(sub, REF), sub.first)
        self.assertFalse(any(m["monthly"] for m in summary([sub], REF)["months"]))
