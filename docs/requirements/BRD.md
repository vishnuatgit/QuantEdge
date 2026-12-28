# QuantEdge — Business Requirements Document (BRD)

## 1. Executive Summary
QuantEdge is an India-first quantitative trading research, backtesting, and simulated paper-trading platform targeting NSE and BSE market participants. The platform provides a ₹10,00,000 simulated INR paper account with strict ledger accounting, event-driven historical backtesting, and provider-independent market data adapters.

## 2. Business Objectives
- Provide an institutional-quality research lifecycle: Market Data → Strategy Design → Event-Driven Backtesting → Statistical Validation → Paper Trading → Risk & Performance Attribution.
- Enforce strict regulatory and data-licensing compliance: never scrape undocumented NSE/BSE endpoints and never connect to real-money brokerage order routing in the prototype.
- Maintain transparent data provenance (`LIVE`, `DELAYED`, `HISTORICAL`, `END_OF_DAY`, `IMPORTED`, `SIMULATED`) on every price record.

## 3. Target Users
- Quantitative researchers and systematic retail/prop traders researching NSE/BSE equities and indices.
- Technical portfolio managers evaluating multi-strategy risk and drawdown behavior in a zero-risk paper sandbox.

## 4. Scope & Non-Goals
- **In Scope:** NSE/BSE instrument master, provider-independent data adapters + CSV importer, 5 implemented technical strategies + visual rule builder, event-driven Python backtester, ₹10,00,000 paper trading engine with Indian statutory cost accounting, portfolio risk analytics, 19-module Next.js UI.
- **Out of Scope (Explicitly Excluded):** Real-money order execution, live brokerage API order placement, scraping exchange websites, personalized investment advice.
