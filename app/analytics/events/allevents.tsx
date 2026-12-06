import EventTemplate from '@/components/templates/EventTemplate';
import React from 'react';

const EventsPage = () => (
  <EventTemplate
    pageTitle="All Events"
    locationFilters
    summary="Every event on the season calendar. Search or filter by country, state, status, or month, then open an event for rankings and results."
  />
);

export default EventsPage;
