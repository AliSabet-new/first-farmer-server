import { promotionStyleBadgeServiceInstance } from "@modules/promotion-style-badge/promotion-style-badge.service";

export class AdminPromotionStyleBadgeService {
  find() {
    return promotionStyleBadgeServiceInstance.list({ activeOnly: false });
  }

  findOne(id: number) {
    return promotionStyleBadgeServiceInstance.findOne(id);
  }

  create(data: Parameters<typeof promotionStyleBadgeServiceInstance.create>[0]) {
    return promotionStyleBadgeServiceInstance.create(data);
  }

  update(id: number, data: Parameters<typeof promotionStyleBadgeServiceInstance.update>[1]) {
    return promotionStyleBadgeServiceInstance.update(id, data);
  }

  remove(id: number) {
    return promotionStyleBadgeServiceInstance.remove(id);
  }
}

export const adminPromotionStyleBadgeService = new AdminPromotionStyleBadgeService();
