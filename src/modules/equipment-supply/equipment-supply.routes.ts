import { createAdminSupplyRoutes, createSupplyKindRoutes } from "@modules/supply/supply.routes";

export const equipmentSupplyRoutes = createSupplyKindRoutes("EQUIPMENT");
export const adminEquipmentSupplyRoutes = createAdminSupplyRoutes("EQUIPMENT");
