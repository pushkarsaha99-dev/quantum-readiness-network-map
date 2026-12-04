import { SupplierAssessmentPage } from "../../../components/SupplierAssessmentPage";

export default async function SupplierDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SupplierAssessmentPage supplierId={id} />;
}
