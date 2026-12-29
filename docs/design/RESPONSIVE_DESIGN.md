# QuantEdge — Responsive Design Specification

Desktop remains the primary quantitative trading workspace, while tablet and mobile remain cleanly usable with **zero horizontal page overflow**.

## Breakpoints (Tailwind v4)
| Tier | Width | Layout Adaptation |
| --- | --- | --- |
| **Large Desktop (`2xl`)** | `≥ 1536px` | Max content `1480px`, 5-column KPI row on Execution, full 12-column chart splits |
| **Desktop (`xl`)** | `1280px–1535px` | Expanded sidebar + 7/5 or 8/4 asymmetric splits (Chart + Allocation / Order Ticket + Blotter) |
| **Laptop (`lg`)** | `1024px–1279px` | 3–4 column KPI grids (prevents currency wrapping/truncation), header Experience Mode visible |
| **Tablet (`md`)** | `768px–1023px` | Collapsible sidebar rail, 2-column KPI grids, scrollable tab strips (`overflow-x-auto`) |
| **Mobile (`< 768px`)** | `320px–767px` | Sidebar opens as mobile Sheet drawer, 1-column stacked cards, horizontal-scroll tables inside `.overflow-x-auto` wrappers |

## Structural Rules
- **Root container:** `<SidebarInset className="min-w-0 bg-background">` prevents flex children (tables/charts) from expanding past viewport width.
- **Tables:** Always wrapped in `overflow-x-auto` inside rounded containers so financial columns stay legible without breaking page scroll.
- **Charts:** Always wrapped in Recharts `<ResponsiveContainer width="100%" height="100%">` inside an explicit height container.
- **Header Controls:** Progressive hiding (`hidden sm:inline-flex`, `hidden md:inline-flex`, `hidden lg:inline-flex`) keeps the mobile top bar uncluttered while preserving Search, Notifications, Guide (`?`), and User Menu.
- **Sidebar Footer Guide:** Expands to full `"How to Use This Page"` card when sidebar is open, cleanly collapses to centered `Compass` icon with native `title` tooltip when collapsed.
