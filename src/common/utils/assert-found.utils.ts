import { AppError } from "@/core";

import { ErrorDefinitions, type AnyErrorDefinition } from "@/common";

export function assertFound<T, U extends AnyErrorDefinition>(
  row: T | null | undefined,
  error: U = ErrorDefinitions.Resource.NotFound as U,
): asserts row is T {
  if (row == null) throw new AppError(error[0], error[1]);
}
