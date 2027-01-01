VERSION 5.00
Begin VB.UserForm frmMenu
   Caption         =   "GESTION SCOLAIRE"
   ClientHeight    =   6000
   ClientWidth     =   9000
   StartUpPosition =   2
   BackColor       =   &H0017365D&
   Begin VB.Label lblTitre
      Caption         =   "GESTION SCOLAIRE"
      Left            =   600
      Top             =   360
      Width           =   7800
      Height          =   600
      Font            =   "Aptos Display"
      FontSize        =   22
      FontBold        =   -1
      ForeColor       =   &H00FFFFFF&
   End
   Begin VB.Label lblSousTitre
      Caption         =   "Bienvenue dans votre établissement"
      Left            =   600
      Top             =   1020
      Width           =   7800
      Height          =   360
      ForeColor       =   &H00D9EAF7&
   End
   Begin VB.CommandButton cmdEleves
      Caption         =   "INSCRIPTIONS / ÉLÈVES"
      Left            =   600
      Top             =   1800
      Width           =   3600
      Height          =   900
      Font            =   "Aptos"
      FontSize        =   12
      FontBold        =   -1
   End
   Begin VB.CommandButton cmdPaiements
      Caption         =   "PAIEMENTS / REÇUS"
      Left            =   4800
      Top             =   1800
      Width           =   3600
      Height          =   900
      Font            =   "Aptos"
      FontSize        =   12
      FontBold        =   -1
   End
   Begin VB.CommandButton cmdDashboard
      Caption         =   "TABLEAU DE BORD"
      Left            =   600
      Top             =   3000
      Width           =   3600
      Height          =   900
   End
   Begin VB.CommandButton cmdParametres
      Caption         =   "PARAMÈTRES"
      Left            =   4800
      Top             =   3000
      Width           =   3600
      Height          =   900
   End
   Begin VB.CommandButton cmdQuitter
      Caption         =   "QUITTER"
      Left            =   3000
      Top             =   4560
      Width           =   3000
      Height          =   720
   End
End
Attribute VB_Name = "frmMenu"
Attribute VB_PredeclaredId = True
Option Explicit

Private Sub cmdEleves_Click()
    frmEleve.Show
End Sub

Private Sub cmdPaiements_Click()
    frmPaiement.Show
End Sub

Private Sub cmdDashboard_Click()
    ActualiserTableauBord
    ThisWorkbook.Worksheets("Accueil").Visible = xlSheetVisible
    ThisWorkbook.Windows(1).Visible = True
    ThisWorkbook.Worksheets("Accueil").Visible = xlSheetVisible
    ThisWorkbook.Worksheets("Accueil").Activate
    Unload Me
End Sub

Private Sub cmdParametres_Click()
    ThisWorkbook.Worksheets("Parametres").Visible = xlSheetVisible
    ThisWorkbook.Worksheets("Parametres").Activate
End Sub

Private Sub cmdQuitter_Click()
    If MsgBox("Fermer l'application Gestion scolaire ?", vbQuestion + vbYesNo) = vbYes Then
        AfficherClasseur
        Unload Me
        ThisWorkbook.Close SaveChanges:=True
    End If
End Sub
