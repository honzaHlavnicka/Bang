import Card from "../Card";
import SmallCards from "./SmallCards";
import NameTag from "./NameTag";
import Cards from "../Cards";
import {type CardType } from "../../modules/GameContext";
import { useDroppable } from "@dnd-kit/core";
import { useTranslation } from "react-i18next";


export default function Player({jmeno,postava = "TESTOVACI2",pocetKaret = 8,pocetZivotu = 0,vylozeneKarty=[],naTahu=false,povoleneUI,playerId,isOnline=true}:{jmeno:string,postava?:string,pocetKaret?:number,pocetZivotu?:number,vylozeneKarty?:Array<CardType>|null,naTahu?:boolean,povoleneUI:string[],playerId:number,isOnline?:boolean}) {
    vylozeneKarty = vylozeneKarty ? vylozeneKarty : [];
    const isDead = pocetZivotu !== undefined && pocetZivotu <= 0;
    const { t } = useTranslation();
    
    // Uděláme hráče droppable
    const {setNodeRef, isOver} = useDroppable({
        id: `player-${playerId}`,
    });
    
    const playerStyle: React.CSSProperties = {
        display: "flex",
        flexDirection: "column",
        borderRadius: "10px",
        backgroundColor: isOver ? "rgba(255, 255, 0, 0.3)" : "transparent",
        transition: "background-color 0.2s",
    };
    return (
            <div
                ref={setNodeRef}
                data-testid={`opponent-${playerId}`}
                data-player-id={playerId}
                data-player-name={jmeno}
                data-health={pocetZivotu}
                data-cards-count={pocetKaret}
                data-is-turn={String(naTahu)}
                data-online={String(isOnline)}
                style={{...playerStyle,  }}
            >
                <div style={{ display: "flex" , justifyContent:"flex-start", alignItems:"center"}}>
                    <div>
                    <NameTag jmeno={jmeno} isDead={isDead} showDeadIndicator={povoleneUI.includes("ZIVOTY")} style={{backgroundColor:(naTahu?"yellow":"white")}} isOnline={isOnline}/>
                    <div style={{display:"flex",flexDirection:"row"}}>
                        {povoleneUI.includes("POSTAVA") ? <Card name={t("player.character_label", { name: postava.toLowerCase() })} image={`/img/karty/postavy/${postava}.png`} />: null}
                        {povoleneUI.includes("ZIVOTY") ? <Card name={t("player.health_label", { count: pocetZivotu })} image={`/img/velkeZivoty/${pocetZivotu}zivoty.png`} />:null}
                    </div>
                    </div>
                    
                    <SmallCards count={pocetKaret} />
                </div>
                <div
                    style={{ transform: "scale(0.7)", transition: "transform 0.2s", marginTop:"-2em", marginBottom:"-2em", marginLeft:"-5em", marginRight:"-5em", minHeight:"4em", minWidth:"100px" }}

                >
                    <Cards dataTestId={`opponent-${playerId}-in-play`} cards={vylozeneKarty}  isRotated={false}  isInline={false}/>
                </div>
            </div>
    );
}