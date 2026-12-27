import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

type Tab = { id: string; label: string; content: ReactNode }

type TabsProps = {
  /** Назва групи вкладок для програм зчитування з екрана. */
  label: string
  tabs: Tab[]
}

export function Tabs({ label, tabs }: TabsProps) {
  const baseId = useId()
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const [selectedId, setSelectedId] = useState(tabs[0]?.id)
  const selectedIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === selectedId),
  )

  function handleKeyDown(event: KeyboardEvent) {
    const last = tabs.length - 1
    const targets: Record<string, number> = {
      ArrowRight: selectedIndex === last ? 0 : selectedIndex + 1,
      ArrowLeft: selectedIndex === 0 ? last : selectedIndex - 1,
      Home: 0,
      End: last,
    }
    const next = targets[event.key]
    if (next === undefined) return

    event.preventDefault()
    setSelectedId(tabs[next].id)
    buttons.current[next]?.focus()
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="flex flex-wrap gap-2"
      >
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            ref={(element) => {
              buttons.current[index] = element
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-controls={`${baseId}-panel-${tab.id}`}
            aria-selected={index === selectedIndex}
            tabIndex={index === selectedIndex ? 0 : -1}
            onClick={() => setSelectedId(tab.id)}
            className="min-h-12 cursor-pointer rounded-10 bg-tab px-5 text-label font-bold text-ink aria-selected:bg-ink aria-selected:text-white"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          tabIndex={0}
          hidden={index !== selectedIndex}
          className="mt-4"
        >
          {tab.content}
        </div>
      ))}
    </div>
  )
}
