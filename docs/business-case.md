# Business case (of this tool)

**Problem:** automation business cases are often built on hours × rate, with guessed times, and nobody ranks the candidates. The result: the loudest idea gets built first, not the best one.
**Value:** a structured, explainable way to decide which processes to automate first: measured baselines instead of guesses, effort and impact on one chart, a roadmap with a cumulative view, and a one-page decision document. Every threshold is a stated, adjustable assumption.
**Who uses it:** a consultant or process owner preparing an automation roadmap with a client (workshop, measurement phase, decision).

**Illustrative example (fictional demo "Brightwater Services", assumptions, not results):** 8 invented processes. With the default assumptions the tool recommends starting with Supplier invoice processing, Customer email triage (standardise first) and Customer onboarding data entry, and it lists Service request dispatching (payback about 60 months, beyond the 36-month horizon) as not recommended. The euro figures in the demo (e.g. about €42.7k expected net benefit per year for the whole portfolio) come from invented inputs and show how the tool works. They are not realised savings and not a claim about any real company.

**Cost to build:** built with Claude Code; hours are logged in the master plan. No running costs (static hosting, no backend).
**Limits:** the model is linear (no discounting), the effort weights and scenario factors are my own estimates, and time measurements must come from the client.
