"use client";
import { useFeed } from "@/lib/feed";
import { Catalog } from "../catalog";

export default function Page() { return <Catalog feed={useFeed()} />; }
