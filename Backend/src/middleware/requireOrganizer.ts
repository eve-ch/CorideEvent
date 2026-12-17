import type { Request, Response, NextFunction } from 'express';

export function requireOrganizer(
    req: Pick<Request, 'session'>,
    res: Response,
    next: NextFunction
) {
    res.setHeader('Cache-Control', 'no-store');

    const organizerId = req.session.organizerId;

    if (!organizerId) {
        res.status(401).json({
            message: 'Du måste vara inloggad.',
        });
        return;
    }

    res.locals.organizerId = organizerId;
    next();
}