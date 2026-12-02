import Asset from "../models/Asset.js";

export const nextAssetTag = async () => {
  let n = (await Asset.countDocuments()) + 1;
  let tag = `AST-${String(n).padStart(3, "0")}`;
  while (await Asset.exists({ assetTag: tag })) {
    n += 1;
    tag = `AST-${String(n).padStart(3, "0")}`;
  }
  return tag;
};

export const getAssetSummary = async () => {
  const [result = {}] = await Asset.aggregate([
    {
      $facet: {
        status: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        categories: [
          { $group: { _id: "$category", count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
      },
    },
  ]);

  const statusRows = result.status || [];
  const byStatus = Object.fromEntries(statusRows.map((row) => [row._id, row.count]));
  const total = statusRows.reduce((sum, row) => sum + row.count, 0);
  const assigned = byStatus.assigned || 0;

  return {
    total,
    assigned,
    available: byStatus.available || 0,
    maintenance: byStatus.maintenance || 0,
    retired: byStatus.retired || 0,
    utilization: total ? Math.round((assigned / total) * 100) : 0,
    categories: (result.categories || [])
      .filter((row) => row._id)
      .map((row) => ({ name: row._id, count: row.count })),
  };
};

// Read-only employee view of current assignments. The Asset collection remains
// the source of truth; employee responses never store a second copy.
export const assignedAssetsByEmployee = async (employeeIds = []) => {
  const byEmployee = new Map();
  const ids = employeeIds.filter(Boolean);
  if (!ids.length) return byEmployee;

  const assets = await Asset.find({
    assignments: { $elemMatch: { employee: { $in: ids }, returnedAt: null } },
  })
    .select("assetTag name serial category assignments")
    .sort({ assetTag: 1 })
    .lean();

  for (const asset of assets) {
    const current = asset.assignments.find((entry) => !entry.returnedAt);
    if (!current) continue;
    const key = String(current.employee);
    if (!byEmployee.has(key)) byEmployee.set(key, []);
    byEmployee.get(key).push({
      _id: asset._id,
      assetTag: asset.assetTag,
      name: asset.name,
      serial: asset.serial,
      category: asset.category,
      assignedAt: current.assignedAt,
    });
  }
  return byEmployee;
};
