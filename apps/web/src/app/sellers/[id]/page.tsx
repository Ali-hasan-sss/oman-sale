import { SellerPublicPage } from '@/components/sellers/seller-public-page';

type SellerPublicRouteProps = {
  params: Promise<{ id: string }>;
};

export default async function SellerPublicRoute({ params }: SellerPublicRouteProps) {
  const { id } = await params;
  return <SellerPublicPage sellerId={id} />;
}
