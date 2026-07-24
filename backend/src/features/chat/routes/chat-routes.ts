import { type Router as ExpressRouter, Router } from "express";
import { requireAuth } from "../../../middleware/auth-middleware";
import { getContacts, getMessages, sendMessage } from "../controllers/chat-controller";

const router: ExpressRouter = Router();

// All chat routes require authentication
router.use(requireAuth);

router.get("/contacts", getContacts);
router.get("/messages/:otherUserId", getMessages);
router.post("/messages", sendMessage);

export { router as chatRouter };
