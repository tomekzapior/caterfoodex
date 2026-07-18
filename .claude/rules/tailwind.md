# Skalowanie Tailwind (próg big-screen 1920)

Domyślne breakpointy Tailwind łapią laptopy i dają im rozmiary pod duży monitor. Przesuń próg dużego ekranu na 1920, żeby laptopy zostały na kompaktowej skali.

W Tailwind v4 (config CSS-first przez `@theme`) nadpisz breakpointy tak, żeby `2xl` startował od 1920. Największe rozmiary tekstu i pionowych odstępów dawaj na `2xl:`, nie na `lg:`.

Wzorce UI: modale ponad stałe formularze, sidebar niezależny od scrolla, profesjonalnie i czytelnie, nie tandetnie. UI dla realnych userów, nie demo.
