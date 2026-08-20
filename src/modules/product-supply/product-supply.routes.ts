import { createAdminSupplyRoutes, createSupplyKindRoutes } from "@modules/supply/supply.routes";

export const productSupplyRoutes = createSupplyKindRoutes("PRODUCT");
export const adminProductSupplyRoutes = createAdminSupplyRoutes("PRODUCT");
