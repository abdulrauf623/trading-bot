import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  ALPACA_DATA_BASE_URL: z.string().url().default("https://data.alpaca.markets"),
  ALPACA_TRADING_BASE_URL: z.string().url().default("https://paper-api.alpaca.markets"),
  ALPACA_API_KEY: z.string().optional(),
  ALPACA_API_SECRET: z.string().optional(),
  SEC_USER_AGENT: z.string().min(1),
  RSS_ENABLED: z.string().default("true"),
  ALPACA_NEWS_ENABLED: z.string().default("false"),
  RATE_LIMIT_WINDOW_MS: z.string().default("60000"),
  RATE_LIMIT_MAX_REQUESTS: z.string().default("120"),
});

const parsed = envSchema.parse(process.env);

export const serverEnv = {
  ...parsed,
  RSS_ENABLED: parsed.RSS_ENABLED === "true",
  ALPACA_NEWS_ENABLED: parsed.ALPACA_NEWS_ENABLED === "true",
  RATE_LIMIT_WINDOW_MS: Number(parsed.RATE_LIMIT_WINDOW_MS),
  RATE_LIMIT_MAX_REQUESTS: Number(parsed.RATE_LIMIT_MAX_REQUESTS),
};
