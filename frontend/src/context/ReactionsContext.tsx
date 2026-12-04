import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "../lib/api";
import type { MyReactions } from "../types";
import { useAuth } from "./AuthContext";

const EMPTY: MyReactions = {
  liked_characters: [],
  bookmarked_characters: [],
  liked_stories: [],
  bookmarked_stories: [],
  liked_playthroughs: [],
  bookmarked_playthroughs: [],
};

interface ReactionsContextValue {
  reactions: MyReactions;
  isLiked: (type: "character" | "story" | "playthrough", id: string) => boolean;
  isBookmarked: (type: "character" | "story" | "playthrough", id: string) => boolean;
  toggle: (
    type: "character" | "story" | "playthrough",
    id: string,
    reaction: "like" | "bookmark"
  ) => Promise<{ active: boolean; like_count?: number | null } | null>;
}

const ReactionsContext = createContext<ReactionsContextValue | null>(null);

export function ReactionsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [reactions, setReactions] = useState<MyReactions>(EMPTY);

  useEffect(() => {
    if (!user) {
      setReactions(EMPTY);
      return;
    }
    api
      .getMyReactions()
      .then(setReactions)
      .catch(() => setReactions(EMPTY));
  }, [user]);

  const keyFor = (
    type: "character" | "story" | "playthrough",
    reaction: "like" | "bookmark"
  ): keyof MyReactions => {
    const prefix = reaction === "like" ? "liked" : "bookmarked";
    const plural =
      type === "character" ? "characters" : type === "story" ? "stories" : "playthroughs";
    return `${prefix}_${plural}` as keyof MyReactions;
  };

  const isLiked = useCallback(
    (type: "character" | "story" | "playthrough", id: string) =>
      reactions[keyFor(type, "like")].includes(id),
    [reactions]
  );

  const isBookmarked = useCallback(
    (type: "character" | "story" | "playthrough", id: string) =>
      reactions[keyFor(type, "bookmark")].includes(id),
    [reactions]
  );

  const toggle = useCallback(
    async (
      type: "character" | "story" | "playthrough",
      id: string,
      reaction: "like" | "bookmark"
    ) => {
      if (!user) return null;
      const k = keyFor(type, reaction);
      const res = await api.toggleReaction({
        target_type: type,
        target_id: id,
        reaction_type: reaction,
      });
      setReactions((prev) => {
        const current = prev[k];
        const next = res.active
          ? Array.from(new Set([...current, id]))
          : current.filter((x) => x !== id);
        return { ...prev, [k]: next };
      });
      return { active: res.active, like_count: res.like_count };
    },
    [user]
  );

  return (
    <ReactionsContext.Provider value={{ reactions, isLiked, isBookmarked, toggle }}>
      {children}
    </ReactionsContext.Provider>
  );
}

export function useReactions() {
  const ctx = useContext(ReactionsContext);
  if (!ctx) throw new Error("useReactions must be used inside ReactionsProvider");
  return ctx;
}
