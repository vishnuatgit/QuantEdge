# QuantEdge — Institutional Design System

## Product Positioning
QuantEdge blends the **analytical precision** of institutional trading terminals, the **clarity** of modern SaaS products, and the **approachability** of guided learning tools — supporting three experience modes on **one shared quantitative infrastructure**.

## Core Pillars
1. **Clarity Over Decoration:** Subtle surfaces (`#0B1220` → `#151F30` → `#1C2A3E`) separate hierarchy using whitespace and typography instead of heavy neon gradients.
2. **Data Honesty First:** Every number carries unit, currency (`INR` / `₹`), timestamp, and provenance badge (`SIMULATED`, `IMPORTED`, `ANALYTICAL_BLACK_SCHOLES`, or `UNSUBSCRIBED`).
3. **Progressive Disclosure (Hick's & Tesler's Laws):**
   - **Beginner (`visual`):** Simplified 7-item core sidebar, plain-English rule summaries, 4-card verdict KPIs, guided 5-step Strategy Builder.
   - **Intermediate (`hybrid`):** Adds Watchlists, Optimizer, Algorithm Library, Portfolio/Positions/Orders/Risk, Journal, Experiments, Audit Logs.
   - **Advanced Algo (`developer`):** Unlocks full Research Workspace, Python Sandbox, Performance Attribution, API Explorer, and Integrations.
4. **Always-Available Guidance:** Every screen ships with a context-aware **"How to Use This Page"** sidebar drawer (`GuideDrawer`) plus the full searchable `/guide` Playbook.
5. **Independent Security:** Experience Mode changes layout complexity **only** — RBAC authorization (`require_permission`) is enforced strictly on FastAPI endpoints.

## Layout Architecture
- **Sidebar (`#0D1726`):** Collapsible (`icon` mode via `Ctrl/⌘+B`), Workspace switcher header, grouped nav items, pinned **"How to Use This Page"** footer trigger.
- **Header (`52px` sticky):** Sidebar trigger, Breadcrumbs, Experience Mode switcher (`Beginner` / `Intermediate` / `Advanced`), Demo RBAC Persona switcher, `⌘K` Search, Market Sessions popover, Notifications bell, `?` Guide trigger, User menu.
- **Content Area:** Max width `1480px`, responsive horizontal padding (`px-5 sm:px-8`), consistent vertical rhythm (`space-y-5` / `space-y-6`).
- **Skip Link:** Keyboard-accessible `"Skip to main content"` targeting `<main id="main-content">`.
