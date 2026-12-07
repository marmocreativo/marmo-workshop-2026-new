import { Gallery } from "@/components/app/gallery";

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ modifier?: string; preset?: string }> }) {
  const { modifier, preset } = await searchParams;
  return <Gallery key={`${modifier ?? ""}|${preset ?? ""}`} initialModifierId={modifier} initialPresetId={preset} />;
}
