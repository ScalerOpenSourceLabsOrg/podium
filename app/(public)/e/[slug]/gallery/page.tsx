import Link from "next/link";
import { getEventBySlug, getTracksForEvent } from "@/lib/queries/events";
import { getGallerySubmissions } from "@/lib/queries/submissions";
import { EmptyState } from "@/components/shared/EmptyState";

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    trackId?: string;
    search?: string;
    sortBy?: "newest" | "oldest" | "title";
  }>;
};

export default async function PublicGalleryPage({
  params,
  searchParams,
}: Params) {
  const { slug } = await params;
  const { trackId, search, sortBy } = await searchParams;
  const event = await getEventBySlug(slug);

  if (!event) return <main className="p-8">Event not found.</main>;

  if (!event.galleryPublic) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 p-12 text-center">
        <EmptyState
          icon="🔒"
          title="Gallery Private"
          description="The public gallery has not been published by the organizers yet."
        />
        <Link
          href={`/e/${slug}`}
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          &larr; Back to Event Page
        </Link>
      </main>
    );
  }

  const submissions = await getGallerySubmissions(slug, {
    trackId,
    search,
    sortBy,
  });
  const tracks = await getTracksForEvent(event.id);

  return (
    <main className="min-h-screen bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="border-b bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div>
            <Link
              href={`/e/${slug}`}
              className="text-xs text-neutral-500 hover:underline"
            >
              &larr; {event.name}
            </Link>
            <h1 className="text-2xl font-bold">Project Gallery</h1>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <form
          method="GET"
          className="flex flex-wrap items-center gap-4 rounded-xl border bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
        >
          <label htmlFor="gallery-search" className="sr-only">
            Search projects
          </label>
          <input
            name="search"
            type="text"
            id="gallery-search"
            defaultValue={search || ""}
            placeholder="Search projects by title, tagline..."
            className="min-w-[200px] flex-1 rounded-md border px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-800"
          />
          <label htmlFor="gallery-track" className="sr-only">
            Fitler by track
          </label>
          <select
            name="trackId"
            id="gallery-track"
            defaultValue={trackId || ""}
            className="rounded-md border px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-800"
          >
            <option value="">All Tracks</option>
            {tracks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <label htmlFor="gallery-sort" className="sr-only">
            Sort projects
          </label>
          <select
            name="sortBy"
            id="gallery-sort"
            defaultValue={sortBy || "newest"}
            className="rounded-md border px-3 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-800"
          >
            <option value="newest">Sort by Newest</option>
            <option value="oldest">Sort by Oldest</option>
            <option value="title">Sort by Title</option>
          </select>

          <button
            type="submit"
            className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white dark:bg-neutral-100 dark:text-neutral-900"
          >
            Apply Filters
          </button>
        </form>

        {submissions.length === 0 ? (
          <EmptyState
            title="No gallery submissions found"
            description="Try changing your search terms or filters."
          />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {submissions.map((sub) => (
              <div
                key={sub.id}
                className="flex flex-col justify-between space-y-4 rounded-xl border bg-white p-6 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <h3 className="text-lg font-bold">{sub.title}</h3>
                    {sub.track && (
                      <span className="rounded bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {sub.track.name}
                      </span>
                    )}
                  </div>
                  {sub.tagline && (
                    <p className="line-clamp-2 text-sm text-neutral-600 dark:text-neutral-400">
                      {sub.tagline}
                    </p>
                  )}
                  <div className="text-xs text-neutral-500">
                    By <span className="font-medium">{sub.team.name}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 border-t pt-3 font-mono text-xs dark:border-neutral-800">
                  {sub.repoUrl && (
                    <a
                      href={sub.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                    >
                      🔗 Code Repo
                    </a>
                  )}
                  {sub.demoUrl && (
                    <a
                      href={sub.demoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 hover:underline dark:text-blue-400"
                    >
                      🚀 Live Demo
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
