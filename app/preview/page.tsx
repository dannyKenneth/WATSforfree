import { notFound } from "next/navigation";
import ListingsFeed from "@/components/ListingsFeed";
import listingsData from "@/data/listings.json";
import type { Listing } from "@/lib/listings";

const listings: Listing[] = listingsData;

export default function LocalPreviewPage() {
  if (process.env.NODE_ENV !== "development") {
    notFound();
  }

  return <ListingsFeed email="Local preview" listings={listings} />;
}
