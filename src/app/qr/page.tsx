"use client";

import { ScanQrCode } from "lucide-react";
import { QrScanner } from "@/components/qr/QrScanner";
import { PageHeader } from "@/components/ui/primitives";
import { useApp } from "@/store/AppProvider";

export default function QrPage() {
  const { d } = useApp();
  return (
    <div>
      <PageHeader title={d.qr.title} subtitle={d.qr.subtitle} icon={<ScanQrCode className="size-6" />} />
      <QrScanner />
    </div>
  );
}
