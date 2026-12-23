import Image from "next/image";
import styles from "./about.module.css";

export function AboutMark() {
  return (
    <Image
      className={styles.glassMark}
      src="/site/about-karto-glass.webp"
      alt=""
      width={1254}
      height={1254}
      sizes="(max-width: 760px) 80vw, 500px"
      priority
    />
  );
}
