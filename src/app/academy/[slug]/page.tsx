import { notFound } from "next/navigation";
import { LessonView } from "@/components/academy/LessonView";
import { getLesson, LESSONS } from "@/data/academy";

export function generateStaticParams() {
  return LESSONS.map((l) => ({ slug: l.slug }));
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!getLesson(slug)) notFound();
  return <LessonView slug={slug} />;
}
