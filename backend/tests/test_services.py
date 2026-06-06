import unittest

from app.services import calculate_fields, calculate_holding_fields, evaluate_holding_labels, evaluate_labels


class ServiceTests(unittest.TestCase):
    def test_calculate_dividend_fields(self):
        stock = {"price": 1500, "dividend_per_share": 50}
        calculated = calculate_fields(stock)

        self.assertEqual(calculated["purchase_amount"], 150000)
        self.assertEqual(calculated["annual_dividend"], 5000)
        self.assertAlmostEqual(calculated["after_tax_dividend"], 3984.25)
        self.assertEqual(calculated["nisa_dividend"], 5000)

    def test_evaluate_buy_and_nisa_labels(self):
        labels = evaluate_labels(
            {
                "price": 2500,
                "market_cap": 1200,
                "dividend_yield": 3.4,
                "dividend_per_share": 85,
                "equity_ratio": 45,
                "payout_ratio": 45,
                "operating_profit": 500,
                "operating_cash_flow": 400,
                "free_cash_flow": 250,
                "shareholder_benefit": False,
            }
        )

        self.assertIn("買い候補", labels)
        self.assertIn("NISA候補", labels)

    def test_evaluate_risk_labels(self):
        labels = evaluate_labels(
            {
                "price": 1800,
                "market_cap": 200,
                "dividend_yield": 6.2,
                "dividend_per_share": 112,
                "equity_ratio": 25,
                "payout_ratio": 92,
                "operating_profit": -10,
                "operating_cash_flow": -20,
                "free_cash_flow": -30,
            }
        )

        self.assertIn("高配当罠注意", labels)
        self.assertIn("決算確認必須", labels)

    def test_calculate_holding_fields(self):
        holding = {
            "shares": 100,
            "average_price": 1000,
            "current_price": 1250,
            "current_dividend_per_share": 40,
            "entry_dividend_per_share": 35,
            "account_type": "特定",
        }
        calculated = calculate_holding_fields(holding)

        self.assertEqual(calculated["acquisition_amount"], 100000)
        self.assertEqual(calculated["market_value"], 125000)
        self.assertEqual(calculated["unrealized_gain"], 25000)
        self.assertEqual(calculated["unrealized_gain_rate"], 25)
        self.assertEqual(calculated["annual_dividend_current"], 4000)
        self.assertAlmostEqual(calculated["after_tax_dividend_current"], 3187.4)
        self.assertEqual(calculated["dividend_delta"], 500)

    def test_evaluate_holding_labels(self):
        labels = evaluate_holding_labels(
            {
                "shares": 100,
                "average_price": 1000,
                "current_price": 1300,
                "current_dividend_yield": 6.0,
                "entry_dividend_yield": 3.5,
                "current_payout_ratio": 85,
                "current_operating_profit": 120,
                "current_operating_cash_flow": 80,
                "current_free_cash_flow": -10,
                "current_per": 24,
                "entry_per": 12,
                "current_dividend_per_share": 30,
                "entry_dividend_per_share": 35,
                "holding_reason": "",
            }
        )

        self.assertIn("保有理由メモ未入力", labels)
        self.assertIn("決算確認", labels)
        self.assertIn("配当リスク確認", labels)
        self.assertIn("割高感確認", labels)
        self.assertIn("利益確定メモ確認", labels)


if __name__ == "__main__":
    unittest.main()
