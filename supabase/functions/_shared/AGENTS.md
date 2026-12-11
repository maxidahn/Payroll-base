# Shared benefit rules

- Share annual entitlement and unpaid-only aguinaldo helpers in functions/_shared; every generator and recalculation preserves separately paid amounts so December cannot omit or repay them.
- Replay approved vacation records chronologically through the shared anniversary-cycle helper for admin, employee, MCP and settlements; retain elapsed cycles for review and allocate oldest eligible balances first so year changes do not reset rights.
- Decide the aguinaldo fortnight only through `isAguinaldoPeriod`/`aguinaldoQuincena` (December Q1; Q2 kept for pre-rule history) in generators, recalculation and admin screens, so the payment fortnight never diverges between server and UI; recalculation skips employees whose aguinaldo already sits in the other December fortnight.
