"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import Image from "next/image";
import Link from "next/link";
import { hubSerif } from "@/components/seller-hub/hub-ui";
import { MarketplaceSwitch, UE } from "@/components/unit-economics/unit-economics-ui";
import type { UnitEconMarketplace } from "@/lib/unit-economics";

export function UnitEconomicsHeader({
  marketplace,
  onMarketplaceChange,
}: {
  marketplace: UnitEconMarketplace;
  onMarketplaceChange: (v: UnitEconMarketplace) => void;
}) {
  return (
    <div className="mb-8">
      <div className="mb-6 flex items-center justify-between gap-4 border-b border-[rgba(1,20,8,0.1)] pb-4">
        <Link href="/" aria-label="На главную KARTO">
          <Image src="/karto-assets/karto-logo-primary.svg" alt="KARTO" width={150} height={40} className="h-9 w-auto" unoptimized />
        </Link>
        <BackToWorkshop />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_1.1fr] lg:gap-8">
        <div className="min-w-0">
          <h1
            className="text-[clamp(1.875rem,2.8vw,2.75rem)] font-semibold leading-[1.1] tracking-tight"
            style={{ ...hubSerif, color: UE.text }}
          >
            Юнит-экономика
          </h1>
          <p
            className="mt-2.5 max-w-xl text-[0.9375rem] leading-[1.65] sm:text-[15px]"
            style={{ color: UE.textMuted }}
          >
            Рассчитайте примерные затраты и прибыль на Ozon и Wildberries — сразу для схем{" "}
            <span className="font-semibold text-[#011408]">FBO</span> и{" "}
            <span className="font-semibold text-[#011408]">FBS</span>
          </p>
        </div>

        <div className="flex items-center justify-start lg:justify-end lg:self-start lg:pt-0.5">
          <MarketplaceSwitch value={marketplace} onChange={onMarketplaceChange} />
        </div>
      </div>
    </div>
  );
}
