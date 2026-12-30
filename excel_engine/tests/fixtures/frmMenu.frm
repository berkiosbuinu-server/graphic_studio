VERSION 5.00
Begin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} frmMenu 
   Caption         =   "Menu principal"
   ClientHeight    =   3600
   ClientLeft      =   120
   ClientTop       =   465
   ClientWidth     =   4800
   OleObjectBlob   =   "frmMenu.frx":0000
   StartUpPosition =   1  'CenterOwner
   Begin MSForms.Label lblTitre 
      Caption         =   "ÉPARGNE"
      BeginProperty Font 
         Name            =   "Tahoma"
         Size            =   14.25
      EndProperty
      Height          =   24
      Left            =   12
      TabIndex        =   0
      Top             =   12
      Width           =   200
   End
   Begin MSForms.CommandButton btnNouveauClient 
      Caption         =   "Nouveau client"
      Height          =   30
      Left            =   12
      TabIndex        =   1
      Top             =   48
      Width           =   150
   End
   Begin MSForms.CommandButton btnQuitter 
      Caption         =   "Quitter"
      Height          =   30
      Left            =   12
      TabIndex        =   2
      Top             =   90
      Width           =   150
   End
   Begin MSForms.Image imgLogo 
      Height          =   40
      Left            =   200
      Top             =   48
      Width           =   40
   End
End
Attribute VB_Name = "frmMenu"
Attribute VB_GlobalNameSpace = False
Private Sub btnNouveauClient_Click()
    frmClient.Show
End Sub
Private Sub btnQuitter_Click()
    Unload Me
End Sub
