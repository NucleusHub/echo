import { Router } from 'express'
import { registry } from '../registry/echoRegistry.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()
router.use(requireAuth)

router.get('/', (_req, res) => res.json(registry.toJSON()))

router.get('/composer-actions', (_req, res) => res.json(registry.composerActions))

export default router
