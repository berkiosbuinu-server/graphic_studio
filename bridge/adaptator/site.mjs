/** Adaptateur de cibles pour le moteur de sites Web (HTML/CSS) : mêmes règles que le Studio et Flutter. */
export const isWideCell = (width, growing) => growing || width > 180;

export const ADAPT_CSS = `
@media (max-width:900px){.row>.cell.wide{flex-grow:1!important}}
@media (max-width:640px){.cell.wide{flex-basis:100%!important}.cell:not(.wide){flex-grow:1!important}}
@media (pointer:coarse){.cell button,.cell input:not([type=checkbox]):not([type=radio]),.cell select{min-height:44px}}
@media (max-width:900px){.cell input,.cell select,.cell textarea,.cell button{max-width:100%;box-sizing:border-box}.cell .table-wrap{overflow-x:auto}}`;
