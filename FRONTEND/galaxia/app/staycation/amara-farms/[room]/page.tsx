import { getAmaraFarmsRoom, getAllAmaraFarmsRoomSlugs } from "../../../data/properties";
import AmaraFarmsRoomClient from "./AmaraFarmsRoomClient";
import { notFound } from "next/navigation";

export async function generateStaticParams() {
    return getAllAmaraFarmsRoomSlugs().map((slug) => ({ room: slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ room: string }> }) {
    const { room: slug } = await params;
    const data = getAmaraFarmsRoom(slug);
    if (!data) return { title: "Room Not Found" };
    return {
        title: `${data.room.name} — ${data.parent.name} | Galaxia Staycation`,
        description: data.room.description,
    };
}

export default async function AmaraFarmsRoomPage(props: { params: Promise<{ room: string }> }) {
    const params = await props.params;
    const data = getAmaraFarmsRoom(params.room);

    if (!data) {
        notFound();
    }

    return <AmaraFarmsRoomClient parent={data.parent} villa={data.room} />;
}
