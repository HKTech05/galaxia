import { Suspense } from "react";
import { getAmaraFarmsRoom, getAllAmaraFarmsRoomSlugs, PropertyData } from "../../../../data/properties";
import BookingClient from "../../../[property]/book/BookingClient";
import { notFound } from "next/navigation";

export async function generateStaticParams() {
    return getAllAmaraFarmsRoomSlugs().map((slug) => ({ room: slug }));
}

export default async function AmaraFarmsRoomBookingPage(props: { params: Promise<{ room: string }> }) {
    const params = await props.params;
    const data = getAmaraFarmsRoom(params.room);

    if (!data) {
        notFound();
    }

    const roomProperty: PropertyData = {
        ...data.parent,
        id: `amara-farms/${data.room.id}`,
        name: data.room.name,
        subtitle: data.room.theme,
        description: data.room.description,
        images: data.room.image ? [data.room.image, ...data.parent.images.slice(1, 4)].filter(Boolean) : data.parent.images,
        maxPersons: data.room.maxPersons || data.parent.maxPersons,
        maxAdults: data.room.maxAdults ?? data.parent.maxAdults,
        maxKids: data.room.maxKids ?? data.parent.maxKids,
        pricing: {
            ...data.parent.pricing,
            weekday: data.room.pricing?.weekday || data.parent.pricing.weekday,
            weekend: data.room.pricing?.weekend || data.parent.pricing.weekend,
            dateOverrides: (data.room.pricing as any)?.dateOverrides || data.parent.pricing.dateOverrides,
        },
        subProperties: undefined,
    };

    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin w-8 h-8 border-2 border-[#C4A265] border-t-transparent rounded-full" /></div>}>
            <BookingClient property={roomProperty} />
        </Suspense>
    );
}
