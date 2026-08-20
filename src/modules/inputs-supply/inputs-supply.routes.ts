import { createAdminSupplyRoutes, createSupplyKindRoutes } from "@modules/supply/supply.routes";

export const inputsSupplyRoutes = createSupplyKindRoutes("INPUTS");
export const adminInputsSupplyRoutes = createAdminSupplyRoutes("INPUTS");
