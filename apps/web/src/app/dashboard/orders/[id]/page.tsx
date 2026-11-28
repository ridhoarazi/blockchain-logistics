import OrderDetail from "@/components/orders/order-detail";

// halaman butuh params runtime (ID order) dan status wallet — render blocking, bukan prere...

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const parsed = Number(id);
  return <OrderDetail orderId={Number.isFinite(parsed) ? parsed : 0} />;
}
