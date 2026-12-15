import { Router } from 'express';
import { oauthInitiate, oauthCallback, githubTokenExchange, oauthConfig } from '../controllers/oauth.controller.js';
const router = Router();
router.get('/config', oauthConfig);
router.get('/:provider', oauthInitiate);
router.get('/:provider/callback', oauthCallback);
router.post('/github/token', githubTokenExchange);
export default router;