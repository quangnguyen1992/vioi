# Vioi

**Hiểu tiền, vui sống.** · Know your money. Enjoy your life.

[Vioi](https://vioi.app) is a personal finance project for Vietnamese households, developed by Clever Academy. This repository contains a local web demo and a JavaScript library for working with Vietnamese đồng (VND).

A Vietnamese speaker might write `65k cà phê` for a 65,000 ₫ coffee or `1 triệu 2` for 1,200,000 ₫. The [finance module](core/finance.mjs) recognizes both expressions. You can try the calculations locally without a bank account, API key, or external service.

## Run the alpha

Use Node.js 22 or later. The demo and Node tests have no npm dependencies.

```sh
git clone https://github.com/quangnguyen1992/vioi.git
cd vioi
npm test
npm start
```

Open the [dashboard](http://127.0.0.1:4173/app) or [property demo](http://127.0.0.1:4173/app?tab=property). Press Ctrl+C to stop the server.

> **Use synthetic data only.** The demo resets on reload. Exports create files on your device. The admin demo has no authentication. Keep the server on localhost and never expose it through a tunnel, proxy, or public host.

## What you can test

The [finance tests](tests/finance.test.mjs) show how the calculations handle everyday questions.

| Question | How Vioi handles it |
| --- | --- |
| How much did I spend? | Deducts refunds and excludes transfers and loan principal from spending. |
| How do we split a bill that doesn't divide evenly? | Allocates whole đồng so every share adds up to the original bill. |
| What is my share of a property worth? | Applies the ownership percentage, excludes watchlist items, and flags missing values. |
| What happens if borrowing costs rise? | Calculates repayment schedules and checks affordability under higher rates while accounting for cash reserves. |

The alpha has no real payments, live market feeds, AI services, or server uploads. The [product specification](docs/PRODUCT.md) and [delivery plan](docs/V1-PLAN.md) describe future work. See the [release criteria](docs/RELEASE-GATES.md) and [QA notes](docs/QA-RESULTS.md) for outstanding checks. No external security audit has been completed.

## Contributing

Useful starting points include regional ways of writing amounts, rounding edge cases, and keyboard navigation in the demo.

1. Read the [security guidelines](docs/SECURITY.md), [architecture](docs/ARCHITECTURE.md), and [repository instructions](CLAUDE.md). See the [review checklist](AGENTS.md) and [property specification](docs/PROPERTY.md) where relevant.
2. Create a branch and add a test with fictional data that demonstrates the issue. For a UI change, include steps to reproduce it and the expected behavior.
3. Run `npm test` and describe the results in your pull request. The optional [browser checks](tests/browser_check.py) require Python, Playwright, and Chromium.

Keep personal financial records, credentials, and real property documents out of issues, screenshots, and test fixtures.

## License

The source code and accompanying technical documentation are available under the [MIT License](LICENSE). Retain the copyright and permission notices when redistributing copies or substantial portions.

The Vioi logos, Vivi character, and other brand artwork are excluded from this grant. The license grants no trademark rights.
