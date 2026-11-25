import type { Request, Response } from 'express';

import { getRequiredParam } from '../../shared/utils/request';
import type { ListAdsQuery } from '../ads/ads.validation';
import { usersService } from './users.service';

export class UsersController {
  async me(req: Request, res: Response) {
    res.json({ data: await usersService.me(req.user!.id) });
  }

  async getPublicSeller(req: Request, res: Response) {
    res.json({ data: await usersService.getPublicSeller(getRequiredParam(req, 'id')) });
  }

  async listPublicSellerAds(req: Request, res: Response) {
    res.json({
      data: await usersService.listPublicSellerAds(
        getRequiredParam(req, 'id'),
        req.query as unknown as ListAdsQuery
      )
    });
  }

  async updateProfile(req: Request, res: Response) {
    res.json({ data: await usersService.updateProfile(req.user!.id, req.body) });
  }

  async changePassword(req: Request, res: Response) {
    res.json({ data: await usersService.changePassword(req.user!.id, req.body) });
  }

  async requestEmailChange(req: Request, res: Response) {
    res.json({ data: await usersService.requestEmailChange(req.user!.id, req.body) });
  }

  async verifyEmailChange(req: Request, res: Response) {
    res.json({ data: await usersService.verifyEmailChange(req.user!.id, req.body) });
  }

  async requestPhoneVerification(req: Request, res: Response) {
    res.json({ data: await usersService.requestPhoneVerification(req.user!.id, req.body) });
  }

  async verifyPhone(req: Request, res: Response) {
    res.json({ data: await usersService.verifyPhone(req.user!.id, req.body) });
  }

  async deleteOwnAccount(req: Request, res: Response) {
    res.json({ data: await usersService.deleteOwnAccount(req.user!.id) });
  }

  async list(_req: Request, res: Response) {
    res.json({ data: await usersService.list() });
  }
}

export const usersController = new UsersController();
