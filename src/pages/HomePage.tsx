import { useEffect } from 'react'
import { home } from '../content/home'
import { HomeHeader } from '../features/home/HomeHeader'
import { HomeSections } from '../features/home/HomeSections'
import { LeadForm } from '../features/leads/LeadForm'
import { contactList, homeSite } from '../features/site/site'
import {
  usePublishedSite,
  useSitePhotos,
} from '../features/site/usePublishedSite'

export function HomePage() {
  // undefined — чекаємо на базу, null — беремо тексти з home.ts.
  const published = usePublishedSite()
  const site = published ?? homeSite
  const contacts = published
    ? contactList(published.contacts)
    : home.contacts.items
  const photoUrl = useSitePhotos(site)
  const ready = published !== undefined

  // Сторінка зʼявляється після завантаження скрипта, тому за прямим
  // посиланням на секцію браузер сам її ще не знаходить.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (ready && id) document.getElementById(id)?.scrollIntoView()
  }, [ready])

  return (
    <>
      <HomeHeader hasContacts={contacts.length > 0} />
      {/* Доки чекаємо, тексти займають місце, але їх не видно: інакше стара
          ціна на мить зʼявилася б і змінилася. */}
      <main aria-busy={!ready} className={ready ? undefined : 'home-waiting'}>
        <HomeSections
          site={site}
          contacts={contacts}
          photoUrl={photoUrl}
          form={<LeadForm />}
        />
      </main>
    </>
  )
}
