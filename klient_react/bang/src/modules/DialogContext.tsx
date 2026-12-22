import { createContext, useContext, type ReactNode } from "react";
import type { CardType } from "./GameContext";

type dialogBase = {
    dialogId?: string;
    notClosable?: boolean;
    dialogHeader?: string;
}
type selectCardDialog = {
    type:"SELECT_CARD",
    data:{
        cards:Array<CardType>;
        min:number;
        max:number;
    }
    callback?:(selectedCards:Array<number>)=>void;
}

type selectPlayerDialog = {
    type:"SELECT_PLAYER",
    data:{
        players:Array<{id:number,name:string}>,
        min:number,
        max:number
    }
    callback:(selectedPlayers:number[])=>void;
}

type confirmActionDialog = {
    type:"CONFIRM_ACTION",
    data:{
        actions:Array<{id:number,name:string}>,
        card?:CardType,
        hint?:string,
    }
    callback?:(selectedAction:number)=>void;
}
type infoDialog = {
    type:"INFO",
    data:{
        header?:string;
        message:string;
        image?:string;
    }
}

type confirmDialog = {
    type:"CONFIRM",
    data:{
        message?:string,
        title?:string,
        confirmText?:string,
        cancelText?:string,
        hideCancel?:boolean,
    },
    callback?:(confirmed:boolean)=>void;
}

type textDialog = {
    type:"TEXT",
    data:{
        title?:string;
        placeholder?:string;
        buttonText?:string;
        defaultValue?:string;
    },
    callback?:(text:string)=>void;
}

type luckyWheelDialog = {
    type:"LUCKY_WHEEL",
    data:{
        options:Array<{id:number,name:string,color:string}>;
        chosedOptionId:number;

    },
    callback?:(selectedOption:number)=>void;
}

type jsxDialog = {
    type: "JSX";
    data: {
        content: ReactNode;
    };
};

export type DialogState = (dialogBase & selectCardDialog) | (dialogBase & selectPlayerDialog) | (dialogBase & confirmActionDialog) | (dialogBase & infoDialog) | (dialogBase & confirmDialog) | (dialogBase & textDialog) | (dialogBase & luckyWheelDialog) | (dialogBase & jsxDialog) | null;

export type DialogContextType = {
    dialog: DialogState;
    openDialog: (dialog:DialogState) => void;
    closeDialog: () => void;
    closeDialogById?: (dialogId: string) => void;

};

export const DialogContext = createContext<DialogContextType | null>(null);



export function useDialog() {
    const context = useContext(DialogContext);
    if (!context) throw new Error("useDialog must be used within a DialogProvider");
    return context;
}