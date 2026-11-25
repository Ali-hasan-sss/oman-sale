import type { Prisma } from '@prisma/client';

import { prisma } from '../../shared/prisma/client';
import type { ListAdsQuery } from '../ads/ads.validation';
import type { UpdateProfileDto } from './users.validation';

const publicUserSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatar: true,
  coverUrl: true,
  role: true,
  bio: true,
  isVerified: true,
  isActive: true,
  isBlocked: true,
  profileCompleted: true,
  trustBadgeStatus: true,
  trustIdentityDocType: true,
  trustIdentityDocUrl: true,
  trustBadgeReviewedAt: true,
  trustBadgeRejectionReason: true,
  lastSeenAt: true,
  createdAt: true
} as const;

const publicSellerSelect = {
  id: true,
  fullName: true,
  phone: true,
  avatar: true,
  coverUrl: true,
  bio: true,
  isBlocked: true,
  isActive: true,
  trustBadgeStatus: true,
  createdAt: true,
  _count: {
    select: {
      ads: {
        where: {
          deletedAt: null,
          isActive: true,
          storeId: null
        }
      }
    }
  }
} as const;

export class UsersRepository {
  findById(id: string) {
    return prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: publicUserSelect
    });
  }

  findPublicSellerById(id: string) {
    return prisma.user.findFirst({
      where: {
        id,
        deletedAt: null,
        isActive: true,
        isBlocked: false,
        role: 'USER'
      },
      select: publicSellerSelect
    });
  }

  list() {
    return prisma.user.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' } });
  }

  findByIdWithPassword(id: string) {
    return prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  updateProfile(id: string, data: UpdateProfileDto) {
    return prisma.user.update({
      where: { id },
      data: {
        ...(data.fullName !== undefined && { fullName: data.fullName }),
        ...(data.phone !== undefined && { phone: data.phone || null }),
        ...(data.bio !== undefined && { bio: data.bio || null }),
        ...(data.avatar !== undefined && { avatar: data.avatar || null }),
        ...(data.coverUrl !== undefined && { coverUrl: data.coverUrl || null })
      },
      select: publicUserSelect
    });
  }

  updatePassword(id: string, password: string) {
    return prisma.user.update({
      where: { id },
      data: { password }
    });
  }

  updateEmail(id: string, email: string) {
    return prisma.user.update({
      where: { id },
      data: { email, isVerified: true },
      select: publicUserSelect
    });
  }

  listPublicAds(userId: string, query: ListAdsQuery) {
    const where: Prisma.AdWhereInput = {
      userId,
      storeId: null,
      deletedAt: null,
      isActive: true,
      ...(query.q && {
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } }
        ]
      })
    };
    const skip = (query.page - 1) * query.limit;

    return Promise.all([
      prisma.ad.findMany({
        where,
        skip,
        take: query.limit,
        include: {
          images: { where: { deletedAt: null }, orderBy: { sortOrder: 'asc' } },
          promotion: { include: { plan: true } },
          category: true
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.ad.count({ where })
    ]).then(([items, total]) => ({ items, total, page: query.page, limit: query.limit }));
  }

  async deleteOwnAccount(id: string, passwordHash: string) {
    const now = new Date();
    const deletedEmail = `deleted+${id}@deleted.omansale.invalid`;

    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now }
      }),
      prisma.pushToken.deleteMany({ where: { userId: id } }),
      prisma.ad.updateMany({
        where: { userId: id, deletedAt: null },
        data: { deletedAt: now, status: 'ARCHIVED', isActive: false }
      }),
      prisma.store.updateMany({
        where: { userId: id, deletedAt: null },
        data: {
          deletedAt: now,
          isActive: false,
          phone: null,
          nationalId: 'DELETED',
          commercialRegistrationNumber: null,
          trustCommercialRegDocUrl: null,
          trustOcciDocUrl: null,
          trustSmeDocUrl: null,
          trustOtherDocUrl: null,
          trustOtherDocLabel: null
        }
      }),
      prisma.user.update({
        where: { id },
        data: {
          deletedAt: now,
          isActive: false,
          isVerified: false,
          fullName: 'Deleted User',
          email: deletedEmail,
          phone: null,
          avatar: null,
          coverUrl: null,
          bio: null,
          googleId: null,
          appleId: null,
          password: passwordHash,
          trustIdentityDocType: null,
          trustIdentityDocUrl: null,
          trustBadgeRejectionReason: null,
          tokenVersion: { increment: 1 }
        }
      })
    ]);
  }
}

export const usersRepository = new UsersRepository();
