const BLOCKER_KEYWORDS = {
    gambling: ["bet", "casino", "lottery", "slots", "poker", "roulette"],
    games: ["videogames", "play", "steam", "game", "mario", "sonic", "sega", "nintendo", "xbox", "playstation"],
    social: ["social", "chat", "tiktok", "youtube", "facebook", "instagram", "snapchat", "rumble", "bluesky"],
    adult: ["xxx", "porn", "adult", "onlyfans", "fansly", "pornhub", "xvideos"],
};

export function referCtgry(domain) {
    const lowercaseDomain = domain.toLowerCase();
    for (const [ctgry, keyWords] of Object.entries(BLOCKER_KEYWORDS)) {
        if (keyWords.some(word => lowercaseDomain.includes(word))) {
            return ctgry;
        }
    }
    return "custom";
}