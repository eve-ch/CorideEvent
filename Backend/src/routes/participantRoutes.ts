
import {Router} from 'express';
import {prisma} from '../prisma';
import { createHash } from 'node:crypto';
import {isValidAccessToken, isAccessLinkExpired,} from '../validation-and-services/accessLinkValidation';
import { validateRegistration } from '../validation-and-services/registrationValidation';

import participantReadRoutes from './participants/participantReadRoutes';
import participantRegistrationRoutes from './participants/participantRegistrationRoutes';

export const participantRoutes = Router();

participantRoutes.use(participantReadRoutes);
participantRoutes.use(participantRegistrationRoutes);