# Ticket Feedback & CSAT Implementation Tasks

- [x] Create `src/models/TicketFeedback.js` with Option B schema.
- [x] Add `submitFeedback` schema logic in `src/validators/ticket.validator.js`.
- [x] Implement `submitFeedback` in `src/services/ticket.service.js`.
- [x] Bind `submitFeedback` controller logic in `src/controllers/ticket.controller.js`.
- [x] Wire the `POST /api/v1/tickets/:ticketId/feedback` route in `src/routes/ticket.routes.js`.
- [x] Update `src/services/agent.service.js`:
    - [x] Real MongoDB Aggregation for `getAgentDashboard` (`totalRatings`, `avgFeedback`, `csat`, `ratingBreakdown`).
    - [x] Inject feedback prompt messaging in `resolveTicket` and `closeTicket` flow.
- [x] Add telegram inline keyboard feedback handling in `src/controllers/channel.controller.js`.
