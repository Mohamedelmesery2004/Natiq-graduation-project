# Agent Rating and CSAT System Implementation Plan

This plan details the implementation of a real database-backed rating and Customer Satisfaction (CSAT) analytics system for the multi-tenant Natiq platform.

## Proposed Changes

### Data Model Design (Option B Chosen)
We will proceed with **Option B: Separate `TicketFeedback` collection**.

**Why Option B?**
1. **Scalability:** Isolates feedback metadata from core transactional ticket operations. As the system scales and feedback metrics become complex, we won't bloat the `Ticket` documents.
2. **Aggregations:** Constructing detailed aggregations (daily breakdowns, CSAT grouping, agent leaderboards) across millions of feedback documents is much more index-friendly when operating on a dedicated structure without scanning large ticket payloads.
3. **Immutability & Audit:** Ensures feedback records are strongly enforced as insert-only audit logs that map linearly to `agentId`.

---

### Phase 1: Models and Schema
#### [NEW] `src/models/TicketFeedback.js`
Create the TicketFeedback model with fields:
- `companyId` (Ref: Company)
- `ticketId` (Ref: Ticket)
- `agentId` (Ref: User)
- `userId` (Ref: User)
- `rating` (Number, 1-5, required)
- `comment` (String, optional)
- `channel` (String, telegram/web)
- `submittedAt` (Date)
- Compound unique index on `{ ticketId: 1, userId: 1 }` to naturally prevent duplicate submissions.
- Compound indices for rapid analytics aggregation: `{ companyId: 1, agentId: 1, submittedAt: -1 }`.

---

### Phase 2: Feedback Request Auto-Flow (WebChat & Telegram)
#### [MODIFY] `src/services/agent.service.js`
In `resolveTicket` and `closeTicket`:
- Inject a hook that automatically initiates the feedback request.
- For **Webchat**: Emit a `chat:systemMsg` prompting the user: "Please rate your support experience from 1 to 5" with interactive UI buttons.
- For **Telegram**: Send a message with Telegram Inline Keyboard buttons containing [1 ⭐] to [5 ⭐] pointing to a callback data action like `feedback:ticketId:rating`.

#### [MODIFY] `src/controllers/channel.controller.js` (Telegram Callback Handler)
- Listen for Telegram inline keyboard callbacks matching `feedback:.*`.
- Automatically register the feedback in `TicketFeedback`.
- Prompt the user: "Would you like to leave a comment?" (and map their next message to the feedback record if they reply).

---

### Phase 3: REST API for Feedback Submission
#### [MODIFY] `src/validators/ticket.validator.js`
- Expose the validation rule `submitFeedback` requiring a valid 1-5 rating.

#### [MODIFY] `src/controllers/ticket.controller.js` & `src/services/ticket.service.js`
- Create `submitFeedback` controller and service.
- Implement rules:
  - Check if ticket belongs to `req.userId`
  - Check if ticket status is `resolved` or `closed`
  - Map `agentId` strictly from `ticket.assignedTo` to prevent rating manipulation.
  - Check for existing feedback or rely on MongoDB unique constraint.

#### [MODIFY] `src/routes/ticket.routes.js`
- Add `POST /:ticketId/feedback` -> `ticketController.submitFeedback`.

---

### Phase 4: Agent Dashboard Analytics Refactor
#### [MODIFY] `src/services/agent.service.js` (`getAgentDashboard`)
- Create a dedicated MongoDB Aggregation pipeline against `TicketFeedback` for the exact `agentId` and `companyId`.
- **Metrics Calculation Rules (Aggregation):**
  - `$count`: `totalRatings`
  - `$avg`: `avgFeedback`
  - `$sum`: conditional sum where `rating >= 4` -> `CSAT = (satisfied / total) * 100` 
  - `$group` by rating score: to generate `ratingBreakdown` (1 to 5 mapping).
- Replace the current dummy mocked `uiKpis.avgFeedback` and `uiKpis.castScore` with these real DB-provided results.
- Add the `feedbackStats` block for more granular analytics if required by the frontend standard.

## User Review Required

> [!IMPORTANT]
> **Feedback Auto-flow UI:** Telegram allows inline buttons naturally. For Webchat, I will assume your frontend handles a standard incoming message payload type (e.g. meta flag `type: 'feedback_request'`) to render the 5 stars. Are you okay with sending a specific meta tag for the webchat prompt?

> [!WARNING]
> **Duplicate Feedback Handling:** The system will use a unique compound DB index (`ticketId` + `userId`) to violently block duplicate ratings. Subsequent attempts will throw a clean API Validation error. Is this acceptable?

## Open Questions
- Is there any backfill required for existing resolved tickets? (We can write a quick migration script or simply leave old tickets unrated).

## Verification Plan
1. Send a POST request to `/api/v1/tickets/:ticketId/feedback` on an open ticket -> Expect 400.
2. Resolve ticket, submit feedback -> Expect 200.
3. Submit second feedback on same ticket -> Expect 409 Conflict.
4. Retrieve dashboard via `/api/v1/agent/dashboard/overview` -> Observe mathematically correct `avgFeedback` and `castScore` based on the database seed.
