// Legacy chart exports retained for compatibility.
// The live DashboardPage now renders charts directly from
// GET /api/v1/dashboard/overview.
import { ResponsiveContainer } from "recharts";

function EmptyChart() {
  return (
    <div style={{
      width: "100%", height: "100%", minHeight: 180,
      display: "grid", placeItems: "center",
      color: "#7D899D", fontSize: 13,
      background: "#F4F6FB", borderRadius: 12
    }}>
      Live chart data is available on the Overview dashboard.
    </div>
  );
}

export function RevenueChart() { return <EmptyChart />; }
export function ProductSalesChart() { return <EmptyChart />; }
export function InventoryChart() { return <EmptyChart />; }
export function SalesDistributionChart() { return <EmptyChart />; }
