/* Entry for public/services.js: exposes the services to the plain-JS app. */
import { createAgent, detectAgent, AgentError } from './services/aiAgent';
import { narrationUsesOnlyFacts, SLIDE_IDS, LIMITS, ROLES } from './services/agentPrompts';
import { createTTS, toSpeech, VOICES } from './services/ttsService';
import { createSTT, pickSTTMode } from './services/sttService';
import { createAuth, AuthError, TERMS_VERSION } from './services/authService';
import { createCloud, createSync, SyncError } from './services/cloudSync';
import { evaluate, chairStatus, stepOf, worse } from './engine/crossRules';
import { calculateCostReduction, fcrDefaults, parseSop } from './engine/costReduction';
import * as IdeaModel from './ideas/ideaModel';
import * as EngFlow from './ideas/engineerFlow';
import { createLocalRepo, createNetlifyRepo, detectRepo, RepoError } from './services/ideasRepo';
import { snapKey } from './ideas/snapshot';
import { createBilling, BillingError, DEFAULT_LIMITS as PLAN_LIMITS, safeStripeUrl } from './services/billing';

const g = globalThis as unknown as Record<string, unknown>;
g.FBCAgent = { createAgent, detectAgent, AgentError, narrationUsesOnlyFacts, SLIDE_IDS, LIMITS, ROLES };
g.FBCTTS = { createTTS, toSpeech, VOICES };
g.FBCSTT = { createSTT, pickSTTMode };
g.FBCAuth = { createAuth, AuthError, TERMS_VERSION, createCloud, createSync, SyncError };
g.FBCBilling = { createBilling, BillingError, PLAN_LIMITS, safeStripeUrl };
g.FBCRules = { evaluate, chairStatus, stepOf, worse };
g.FBCCost = { calculateCostReduction, fcrDefaults, parseSop };
g.FBCIdeas = { ...IdeaModel, ...EngFlow, createLocalRepo, createNetlifyRepo, detectRepo, RepoError, snapKey };
