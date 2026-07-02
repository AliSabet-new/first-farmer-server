export class AdminUtils {
  static parseId(req: { params: Record<string, string | undefined> }): number {
    return Number(req.params.id);
  }

  static buildPagination(page: number, limit: number, total: number) {
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

    return {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page + 1 < totalPages,
      hasPreviousPage: page > 0,
    };
  }
}
